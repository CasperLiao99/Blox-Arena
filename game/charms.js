/* =====================================================================
   charms.js — charms and finishers (their ask, 2026-12-08, from their Rivals video, in our own
   designs). A charm is a little trinket hanging off the side of a weapon on a glass ring, swinging
   as the weapon moves; a finisher is how someone you eliminate with that weapon goes (the
   look of effects.js FX.gib). Both are yours for one weapon, as wraps are. Their rules: charms go on
   every weapon, finishers only on the ones that can hurt someone (2026-12-10: every weapon but the
   Flashbang). Also the boxes they come in (the Wrap Box, Wrap Box 2 and 3, the Charm Capsule, the
   Finisher Pack and Finisher Pack 2) and the Daily Shop's picks. What you own is progress.js's; the
   opening is unbox.js's.
   ===================================================================== */
'use strict';

// ---- settings --------------------------------------------------------------------------------
const CHARM_PRICES = [3, 4, 8, 15, 25];         // cubes, by rarity (the Daily Shop; Rivals' 3-4 keys)
const FIN_PRICES = [8, 12, 20, 35, 60];
/* the Daily Shop (their Rivals screenshots, 2026-12-10): each row DAILY_N (two rows of 7, Rivals'
   14), the featured wraps on top DAILY_FEAT (Rivals' skins row), and "refresh shop now" for
   DAILY_REFRESH cubes (Rivals: 3 keys) */
const DAILY_N = 14;
const DAILY_FEAT = 5;
const DAILY_REFRESH = 3;
/* a charm's size (their ask, 2026-12-10: "too big for the weapon"; Rivals' are small, a ring and a
   trinket about a twentieth of a rifle): the two together CHARM_SIZE of the AK's length, the same on
   every weapon. In the charm's own units (it's 1 tall): the ring (its radius, its thickness) and the
   trinket under it (at its biggest) */
const CHARM_SIZE = 0.06;
/* how it hangs (their ask, 2026-12-10, from a Rivals picture: the ring "shouldn't be floating away from
   the charm", and a grey hook on the weapon that's there only while a charm is on). A metal hook comes
   out of the weapon (the Fists: none, the ring goes into the arm; a grenade's or a flashbang's: none, the
   ring goes through the pin's pull ring), the glass ring hangs from the hook, and the charm hangs from
   the ring by a little loop on its top that the ring goes through. In the charm's units: */
const CHARM_RING = { R: 0.115, r: 0.03 };   // the glass ring: its radius, its thickness
const CHARM_EYE = { R: 0.05, r: 0.013 };               // the charm's own loop on its top
const CHARM_HOOK = { R: 0.055, r: 0.017 };             // the hook: its bend, its wire
const CHARM_BODY = 0.62;           // the charm itself, at its biggest
const CHARM_OUT = 0.06;            // (radians) the least it hangs out from the weapon's side: never into it
/* the charms (all our own): name, rarity (progress.js RARITIES); pass = only from the Pass */
const CHARM_LOOKS = {
  duck: { name: 'Rubber Duck', r: 0 },
  dice: { name: 'Lucky Die', r: 0 },
  donut: { name: 'Sprinkle Donut', r: 0 },
  acorn: { name: 'Acorn', r: 0 },
  cherry: { name: 'Cherries', r: 0 },
  mush: { name: 'Toadstool', r: 0 },
  star: { name: 'Gold Star', r: 1 },
  heart: { name: 'Big Heart', r: 1 },
  cactus: { name: 'Cactus Pot', r: 1 },
  fish: { name: 'Goldfish', r: 1 },
  bulb: { name: 'Bright Idea', r: 1 },
  ghost: { name: 'Boo', r: 2 },
  planet: { name: 'Ringed Planet', r: 2 },
  rocket: { name: 'Rocket', r: 2 },
  skull: { name: 'Bone Head', r: 2 },
  crown: { name: 'Royal Crown', r: 3 },
  gem: { name: 'Prism Gem', r: 3 },
  cube: { name: 'Mini Cube', r: 3, pass: true },     // (our currency's cube)
  trophy: { name: 'Champion Cup', r: 4, pass: true }  // (the Pass's last but one: for every weapon)
};
/* the finishers: name, rarity, colour (its card and the menus), p: the Finisher Pack it's in (1, or 2:
   Finisher Pack 2; their ask, 2026-12-10: two packs). How each one looks is effects.js FIN_FX */
const FIN_LOOKS = {
  confetti: { name: 'Confetti', r: 0, c: '#ff5fa2', p: 1 },
  flowers: { name: 'Bloom', r: 0, c: '#ff8fcf', p: 1 },
  coins: { name: 'Jackpot', r: 1, c: '#ffc23d', p: 1 },
  balloon: { name: 'Float Away', r: 1, c: '#ff4f6d', p: 1 },
  cubes: { name: 'Cube Burst', r: 2, c: '#4fe6ff', p: 1 },
  ghost: { name: 'Spirit', r: 2, c: '#cfe8ff', p: 1 },
  bolt: { name: 'Thunderstrike', r: 3, c: '#ffe066', p: 1 },
  bubbles: { name: 'Bubble Pop', r: 0, c: '#8fe3ff', p: 2 },
  paint: { name: 'Paint Splat', r: 0, c: '#ff7a3d', p: 2 },
  melt: { name: 'Meltdown', r: 1, c: '#7dff5a', p: 2 },
  fireworks: { name: 'Fireworks', r: 1, c: '#ff4fd8', p: 2 },
  freeze: { name: 'Deep Freeze', r: 2, c: '#8fd8ff', p: 2 },
  meteor: { name: 'Meteor', r: 3, c: '#ff8a2a', p: 2 },
  void: { name: 'Black Hole', r: 3, c: '#b45cff', pass: true }
};
const CHARM_WEAPONS = Object.keys(WEAPON_DEFS);                                    // every weapon
const FIN_WEAPONS = CHARM_WEAPONS.filter(k => (WEAPON_DEFS[k].damage || 0) > 0);   // the ones that hurt: not the Flashbang
const CHARMS = [], FINS = [];
for (const w of CHARM_WEAPONS) for (const look in CHARM_LOOKS) { const L = CHARM_LOOKS[look]; CHARMS.push({ id: w + '_' + look, look, w, name: L.name, r: L.r, price: CHARM_PRICES[L.r], pass: !!L.pass }); }
for (const w of FIN_WEAPONS) for (const look in FIN_LOOKS) { const L = FIN_LOOKS[look]; FINS.push({ id: w + '_' + look, look, w, name: L.name, r: L.r, price: FIN_PRICES[L.r], pass: !!L.pass }); }
const CHARM_BY_ID = Object.fromEntries(CHARMS.map(c => [c.id, c]));
const FIN_BY_ID = Object.fromEntries(FINS.map(f => [f.id, f]));

/* the boxes (Rivals': one random thing for a random weapon, at their key prices in cubes). kind: what
   comes out; looks: a wrap box's own wraps (three boxes, three sets, each with all four rarities and
   one of the three Legendary wraps sold); pack: a finisher pack's own finishers (FIN_LOOKS p). Every
   box has the same odds (their ask, 2026-12-10), by rarity: Common, Rare, Epic, Legendary. For a
   weapon you own first, then the others (Charms.roll); never one you already own (all of them
   yours: your cubes back) */
const BOX_ODDS = [60, 28, 10, 2];
const BOXES = {
  box1: { name: 'Wrap Box', kind: 'wrap', price: 5,
    looks: ['mustard', 'sand', 'salmon', 'magenta', 'granite', 'glitch', 'brick', 'crystal', 'baroque', 'lowpoly', 'magma'] },
  box2: { name: 'Wrap Box 2', kind: 'wrap', price: 5,
    looks: ['olive', 'sky', 'bubblegum', 'woodland', 'spots', 'scales', 'foil', 'crackle', 'citrus', 'plastic', 'prism'] },
  box3: { name: 'Wrap Box 3', kind: 'wrap', price: 5,
    looks: ['desert', 'arctic', 'checker', 'ivory', 'tiger', 'carbon', 'hex', 'volt', 'cubic'] },
  capsule: { name: 'Charm Capsule', kind: 'charm', price: 3 },
  fpack: { name: 'Finisher Pack', kind: 'fin', price: 10, pack: 1 },
  fpack2: { name: 'Finisher Pack 2', kind: 'fin', price: 10, pack: 2 }
};
for (const id in BOXES) BOXES[id].odds = BOX_ODDS;
const BOX_IDS = Object.keys(BOXES);       // (the ones sold: the Shop)
/* a weapon contract's Charm Capsule (their ask, 2026-12-14: "can only be open for the weapon's charm and not
   random weapon"): one for each weapon, only that weapon's charms in it, the weapon on its top right as on the
   Daily Shop's cards (menus.js boxCard, Progress.conIcon). Not sold: the contracts give them */
for (const w of CHARM_WEAPONS) BOXES['capsule_' + w] = { name: WEAPON_DEFS[w].name + ' Charm Capsule', kind: 'charm', price: 3, w, odds: BOX_ODDS };
const BAG_IDS = Object.keys(BOXES);       // (every box you can have: the Backpack)

const Charms = {
  models: {}, icons: {}, finSrcs: {}, points: {}, live: new Set(),
  _v: new THREE.Vector3(), _a: new THREE.Vector3(), _q: new THREE.Quaternion(), _q2: new THREE.Quaternion(), _q2b: new THREE.Quaternion(), _d: new THREE.Vector3(0, -1, 0), _n: new THREE.Vector3(),

  // ------------------------------------------------------------ what's in a box, the Daily Shop
  /** everything a box can give: [{ cat: 'wrap'|'charm'|'fin', id, r }] (looks only from the box's set) */
  pool(boxId) {
    const b = BOXES[boxId];
    if (!b) return [];
    if (b.kind === 'wrap') return WRAPS.filter(w => w.shop && b.looks.includes(w.look)).map(w => ({ cat: 'wrap', id: w.id, r: w.r }));
    if (b.kind === 'charm') return CHARMS.filter(c => !c.pass && (!b.w || c.w === b.w)).map(c => ({ cat: 'charm', id: c.id, r: c.r }));
    return FINS.filter(f => !f.pass && FIN_LOOKS[f.look].p === b.pack).map(f => ({ cat: 'fin', id: f.id, r: f.r }));
  },
  /** one out of a box: one you don't own yet, for a weapon you own while the box has any of those
      left for you, then for the others (their ask, 2026-12-10, Rivals' way; owns(weapon)). A rarity
      by the odds (only the rarities left), then one of it. null: you have all of it */
  roll(boxId, has, owns) {
    const b = BOXES[boxId], all = this.pool(boxId).filter(x => !has(x));
    if (!b || !all.length) return null;
    const mine = owns ? all.filter(x => owns(this.info(x.cat, x.id).w)) : [], left = mine.length ? mine : all;
    const tot = b.odds.reduce((s, o, r) => s + (left.some(x => x.r === r) ? o : 0), 0);
    let r = -1;
    if (tot > 0) { let k = Math.random() * tot; for (let i = 0; i < b.odds.length; i++) { if (!left.some(x => x.r === i)) continue; k -= b.odds[i]; if (k <= 0) { r = i; break; } } }
    if (r < 0) r = left[0].r;
    const of = left.filter(x => x.r === r);
    return of[Math.floor(Math.random() * of.length)];
  },
  /** the Daily Shop (their ask, from their Rivals video: rows of finishers, wraps and charms, each
      for a different weapon; new every day, and each player's own): DAILY_N of each, every weapon
      once and then some of them a second (a different one), cheapest first as Rivals' rows; and
      feat, DAILY_FEAT more wraps for the top, each for a weapon with a model (Epic or better where
      it has one) */
  daily(day, who) {
    let h = 2166136261 >>> 0;
    for (const ch of day + '|' + String(who || '').toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    const pickOf = list => list[Math.floor(rnd() * list.length)];
    const order = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const fill = (weapons, all) => {
      const out = [], ws = order(weapons);
      // (a look not in the row yet where there is one: the same balloon on three weapons read as the
      // same thing three times)
      const fresh = list => { const f = list.filter(x => !out.some(o => o.look === x.look)); return f.length ? f : list; };
      for (let added = true; out.length < DAILY_N && added;) {
        added = false;
        for (const w of ws) {
          if (out.length >= DAILY_N) break;
          const left = all.filter(x => x.w === w && !out.includes(x));
          if (left.length) { out.push(pickOf(fresh(left))); added = true; }
        }
      }
      return out.sort((a, b) => a.r - b.r || a.price - b.price);
    };
    const wraps = fill(WRAP_WEAPONS, WRAPS.filter(x => x.shop)), feat = [];
    for (const w of order(WRAP_WEAPONS.filter(k => WEAPON_DEFS[k].model))) {
      if (feat.length >= DAILY_FEAT) break;
      const of = WRAPS.filter(x => x.w === w && x.shop && !wraps.includes(x) && !feat.some(f => f.look === x.look)), hi = of.filter(x => x.r >= 2);
      if (of.length) feat.push(pickOf(hi.length ? hi : of));
    }
    return {
      fins: fill(FIN_WEAPONS, FINS.filter(f => !f.pass)),
      wraps,
      charms: fill(CHARM_WEAPONS, CHARMS.filter(c => !c.pass)),
      feat: feat.sort((a, b) => a.r - b.r || a.price - b.price)
    };
  },

  // ------------------------------------------------------------ pictures
  /** a charm's picture (cached), as a data URL: the trinket alone (not its ring), turned a little */
  icon(look) {
    if (this.icons[look]) return this.icons[look];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.05));
    const dl = new THREE.DirectionalLight(0xffffff, 0.95); dl.position.set(2, 3, 4); scene.add(dl);
    const g = this.model(look), rings = [];
    g.traverse(o => { if (o.userData.ring || o.userData.link) rings.push(o); });
    for (const o of rings) o.parent.remove(o);
    g.traverse(o => { if (o.userData.pose) o.rotation.set(0, 0, 0); });      // (one hung by its own part: stood up for its picture, its loop gone)
    g.rotation.y = -0.4;                       // (its front toward the camera, turned a little)
    scene.add(g);
    return (this.icons[look] = UI.shoot(scene, g, 128, 128, 1.12));
  },
  /** a finisher's picture: our own little drawing of it (SVG) */
  finSvg(look) {
    const L = FIN_LOOKS[look], c = L ? L.c : '#fff';
    const O = 'stroke="rgba(0,0,0,.55)" stroke-width="2.5" stroke-linejoin="round"';
    const art = {
      confetti: `<rect x="10" y="12" width="10" height="16" rx="2" fill="#ff5fa2" ${O} transform="rotate(-20 15 20)"/><rect x="36" y="8" width="10" height="16" rx="2" fill="#4fe6ff" ${O} transform="rotate(25 41 16)"/><rect x="24" y="30" width="10" height="16" rx="2" fill="#ffe066" ${O} transform="rotate(-8 29 38)"/><rect x="44" y="34" width="10" height="16" rx="2" fill="#7dff8a" ${O} transform="rotate(35 49 42)"/><rect x="8" y="40" width="10" height="16" rx="2" fill="#b45cff" ${O} transform="rotate(15 13 48)"/>`,
      flowers: `<g ${O}>${[0, 72, 144, 216, 288].map(a => `<circle cx="${32 + 12 * Math.sin(a * Math.PI / 180)}" cy="${30 - 12 * Math.cos(a * Math.PI / 180)}" r="10" fill="#ff8fcf"/>`).join('')}<circle cx="32" cy="30" r="8" fill="#ffd23a"/><path d="M32 42v16" fill="none" stroke="#3fae4a" stroke-width="4"/></g>`,
      coins: `<g ${O}><ellipse cx="32" cy="46" rx="20" ry="8" fill="#d49a1f"/><ellipse cx="32" cy="40" rx="20" ry="8" fill="#ffc23d"/><ellipse cx="32" cy="30" rx="20" ry="8" fill="#ffd56a"/><ellipse cx="32" cy="22" rx="20" ry="8" fill="#ffe08a"/><ellipse cx="32" cy="22" rx="11" ry="4" fill="none" stroke="#d49a1f" stroke-width="2.5"/></g>`,
      balloon: `<g ${O}><ellipse cx="32" cy="24" rx="16" ry="19" fill="#ff4f6d"/><path d="M29 43h6l-3 5z" fill="#d9304f"/></g><path d="M32 48c-6 5 6 8 0 14" fill="none" stroke="#fff" stroke-width="2.5"/><ellipse cx="26" cy="17" rx="4" ry="6" fill="rgba(255,255,255,.55)"/>`,
      cubes: `<g ${O}>${[[20, 34], [44, 34], [32, 16]].map(([x, y]) => `<path d="M${x} ${y - 10}l11 6v13l-11 6-11-6V${y - 4}z" fill="#4fe6ff"/><path d="M${x} ${y + 2}l11-6M${x} ${y + 2}l-11-6M${x} ${y + 2}v13" fill="none" stroke="#0b5e70" stroke-width="2"/>`).join('')}</g>`,
      ghost: `<path d="M14 54V28a18 18 0 0 1 36 0v26l-6-5-6 5-6-5-6 5-6-5z" fill="#f4f6ff" ${O}/><circle cx="25" cy="28" r="4" fill="#1a1a2a"/><circle cx="39" cy="28" r="4" fill="#1a1a2a"/><ellipse cx="32" cy="39" rx="4" ry="5" fill="#1a1a2a"/>`,
      freeze: `<g stroke="#2b7fb8" stroke-width="7" stroke-linecap="round">${[0, 60, 120].map(a => `<path d="M32 8v48" transform="rotate(${a} 32 32)"/>`).join('')}</g><g stroke="#bfeaff" stroke-width="4" stroke-linecap="round" fill="none">${[0, 60, 120, 180, 240, 300].map(a => `<path d="M32 8v24M24 14l8 7 8-7" transform="rotate(${a} 32 32)"/>`).join('')}</g>`,
      bolt: `<path d="M36 4 14 36h14l-6 24 28-36H36l6-20z" fill="#ffe066" ${O}/>`,
      void: `<circle cx="32" cy="32" r="24" fill="#b45cff" opacity=".35"/><path d="M32 10a22 22 0 0 1 22 22M54 32a22 22 0 0 1-22 22M32 54a22 22 0 0 1-22-22M10 32a22 22 0 0 1 22-22" fill="none" stroke="#d9a6ff" stroke-width="4" stroke-linecap="round" transform="rotate(20 32 32)"/><circle cx="32" cy="32" r="13" fill="#0a0012" stroke="#b45cff" stroke-width="3"/>`,
      bubbles: `<g fill="rgba(143,227,255,.38)" stroke="#3fa9d6" stroke-width="2.5"><circle cx="25" cy="37" r="15"/><circle cx="46" cy="21" r="10"/><circle cx="48" cy="46" r="7"/><circle cx="14" cy="14" r="5"/></g>`
        + `<g fill="#fff" opacity=".9"><ellipse cx="19" cy="30" rx="5" ry="2.6" transform="rotate(-38 19 30)"/><ellipse cx="42" cy="17" rx="3.4" ry="1.8" transform="rotate(-38 42 17)"/><circle cx="45.5" cy="43.5" r="1.8"/><circle cx="12.5" cy="12.5" r="1.2"/></g>`,
      paint: `<path d="M31 9c4 0 4 9 8 9s7-6 10-3-3 9 0 11 10 0 10 5-9 3-9 7 5 8 1 11-7-4-10-2-3 9-8 9-3-8-7-8-9 5-12 1 4-7 2-10-10-2-10-7 9-3 9-7-5-8-1-11 7 3 10 1 3-11 7-11z" fill="#ff7a3d" ${O}/>`
        + `<circle cx="55" cy="9" r="3.6" fill="#ff7a3d" ${O}/><circle cx="8" cy="55" r="3" fill="#4fe6ff" ${O}/><circle cx="57" cy="54" r="2.6" fill="#ff4fd8" ${O}/><ellipse cx="25" cy="25" rx="5.5" ry="3" fill="rgba(255,255,255,.5)" transform="rotate(-32 25 25)"/>`,
      melt: `<path d="M15 12h34v15c0 4-3 5-3 9s3 5 3 9c0 4-6 4-6 0v-6c0-3-4-3-4 0v11c0 5-7 5-7 0V36c0-3-4-3-4 0v5c0 4-6 4-6 0s3-5 3-9-4-5-4-9z" fill="#7dff5a" ${O}/>`
        + `<ellipse cx="32" cy="58" rx="22" ry="4" fill="#3fbf2e" ${O}/><circle cx="25" cy="22" r="3.2" fill="#1a3a10"/><circle cx="39" cy="22" r="3.2" fill="#1a3a10"/><ellipse cx="21" cy="16" rx="4" ry="2" fill="rgba(255,255,255,.55)"/>`,
      fireworks: `<g stroke-linecap="round" stroke-width="4">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M32 18v-9" stroke="${a % 90 ? '#ffe066' : '#ff4fd8'}" transform="rotate(${a} 32 27)"/>`).join('')}</g>`
        + `<g fill="#4fe6ff">${[22, 67, 112, 157, 202, 247, 292, 337].map(a => `<circle cx="32" cy="12" r="2.2" transform="rotate(${a} 32 27)"/>`).join('')}</g><circle cx="32" cy="27" r="4.5" fill="#fff"/><path d="M32 42v18" stroke="#ffb35c" stroke-width="3" stroke-dasharray="3 4" stroke-linecap="round"/>`,
      meteor: `<path d="M5 9 41 31 33 39z" fill="#ffe066" opacity=".85"/><path d="M11 3 45 27 37 35 3 13z" fill="#ff8a2a" opacity=".75"/>`
        + `<circle cx="42" cy="42" r="14" fill="#5a3320" ${O}/><circle cx="37" cy="38" r="3.4" fill="#3a1e10"/><circle cx="47" cy="46" r="2.8" fill="#3a1e10"/><circle cx="45" cy="36" r="1.8" fill="#3a1e10"/><path d="M33 47a10 10 0 0 0 13 4" fill="none" stroke="#ff8a2a" stroke-width="2.5" stroke-linecap="round"/>`
    }[look] || `<circle cx="32" cy="32" r="20" fill="${c}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">${art}</svg>`;      // (a size: an <img> of it has one)
  },
  finSrc(look) { return this.finSrcs[look] || (this.finSrcs[look] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(this.finSvg(look))); },
  /** the picture of anything that comes out of a box: a wrap's sheet, a charm, a finisher */
  pic(cat, id) {
    if (cat === 'wrap') { const w = WRAP_BY_ID[id]; return w ? Wraps.roll(w) : ''; }
    if (cat === 'charm') { const c = CHARM_BY_ID[id]; return c ? this.icon(c.look) : ''; }
    const f = FIN_BY_ID[id]; return f ? this.finSrc(f.look) : '';
  },
  /** its name, rarity and weapon: { name, r, w } */
  info(cat, id) { return cat === 'wrap' ? WRAP_BY_ID[id] : cat === 'charm' ? CHARM_BY_ID[id] : FIN_BY_ID[id]; },
  /** the box a look comes out of (its id; null: none, the Pass's) */
  boxOf(cat, look) {
    return BOX_IDS.find(b => {
      const x = BOXES[b];
      return cat === 'wrap' ? x.kind === 'wrap' && x.looks.includes(look) : cat === 'charm' ? x.kind === 'charm' && CHARM_LOOKS[look] && !CHARM_LOOKS[look].pass
        : x.kind === 'fin' && FIN_LOOKS[look] && !FIN_LOOKS[look].pass && x.pack === FIN_LOOKS[look].p;
    }) || null;
  },

  // ------------------------------------------------------------ the 3D charm
  /** a charm on its ring (a fresh copy): the ring's top at (0, 0, 0), where it hangs; about 1 tall, its
      front to +z. userData.hd: how far it reaches to its front or back (half its depth) */
  model(look) {
    if (!this.models[look]) this.models[look] = this.build(look);
    const g = this.models[look].clone(true);
    g.userData.hd = this.models[look].userData.hd;
    return g;
  },
  /** the glass of the ring (one for all): clear, only its edges and a glint catching the light */
  glass() {
    if (this.glassMat) return this.glassMat;
    const m = this.glassMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#eaf7ff').convertSRGBToLinear(), roughness: 0.05, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.16, flatShading: true, depthWrite: false,
      emissive: new THREE.Color('#bfe2f7').convertSRGBToLinear(), emissiveIntensity: 0.18 });
    m.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n'
        + 'float glassF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.35);\n'
        + 'gl_FragColor.rgb += vec3(0.75, 0.9, 1.0) * glassF * 0.8;\ngl_FragColor.a = clamp(gl_FragColor.a + glassF * 0.75, 0.0, 0.92);');
    };
    m.customProgramCacheKey = () => 'charmglass2';
    return m;
  },
  /** the hook's metal (grey, as in their Rivals picture; a little glow: nothing for metal to reflect here) */
  hookMat() {
    return this.hookM || (this.hookM = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a9b1ba').convertSRGBToLinear(), metalness: 0.35, roughness: 0.3,
      emissive: new THREE.Color('#2b3036').convertSRGBToLinear(), emissiveIntensity: 0.6 }));
  },
  /** the hook on the weapon (a fresh one), in the charm's units: out of the weapon along +z, a round plate
      where it goes in, the wire straight out to `reach`, then bent down and back up, like a J. The ring
      hangs in the bottom of the bend: hookHang(reach) */
  hookModel(reach) {
    const H = CHARM_HOOK, m = this.hookMat(), g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(H.r * 2.1, H.r * 2.5, H.r * 1.8, 18), m);
    plate.rotation.x = Math.PI / 2; plate.position.z = H.r * 0.2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(H.r, H.r, reach, 14), m);
    stem.rotation.x = Math.PI / 2; stem.position.z = reach / 2;
    // (from the top of the bend, round outward, down, back toward the weapon and a little up: 290 degrees)
    const bg = new THREE.TorusGeometry(H.R, H.r, 12, 32, 290 * Math.PI / 180);
    bg.rotateZ(160 * Math.PI / 180); bg.rotateY(-Math.PI / 2);
    const bend = new THREE.Mesh(bg, m);
    bend.position.set(0, -H.R, reach);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(H.r * 1.05, 12, 8), m);       // (its end rounded off)
    tip.position.set(0, -H.R + H.R * Math.sin(160 * Math.PI / 180), reach + H.R * Math.cos(160 * Math.PI / 180));
    g.add(plate, stem, bend, tip);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.charm = true; } });
    return g;
  },
  /** where the ring's top goes on a hook of that reach (the ring's wire resting on the bend's bottom) */
  hookHang(reach, out) {
    return (out || new THREE.Vector3()).set(0, -2 * CHARM_HOOK.R + CHARM_HOOK.r + CHARM_RING.r, reach);
  },
  /** (their ask, 2026-12-10: "attach importance to the detail of the charm": round, smooth toys, not a
      pile of blocks; one glass ring, as Rivals'.) Each is made facing +z, sized to CHARM_BODY, and hung
      under the ring by a little loop on its top that the ring goes through */
  build(look) {
    // (colours as they're written: the renderer's output is sRGB, so they go in linear, as world.js's.
    // A glossy toy: a clear coat over its colour)
    const M = {}, lin = c => new THREE.Color(c).convertSRGBToLinear();
    const mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); return M[k] || (M[k] = new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.4, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28 }, o, { color: lin(c) }, o && o.emissive ? { emissive: lin(o.emissive) } : {}))); };
    const mesh = (geo, m, x, y, z, rx, ry, rz, sx, sy, sz) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.scale.set(sx || 1, sy || sx || 1, sz || sx || 1);
      return o;
    };
    const V2 = a => a.map(([x, y]) => new THREE.Vector2(x, y)), V3 = a => a.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const sph = (r, a, b) => new THREE.SphereGeometry(r, a || 36, b || 24);
    const cyl = (t, b, h, s) => new THREE.CylinderGeometry(t, b, h, s || 28);
    const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s || 16);
    const lathe = (pts, n) => new THREE.LatheGeometry(V2(pts), n || 40);                                       // (straight between the points)
    const latheS = (pts, n, seg) => new THREE.LatheGeometry(new THREE.SplineCurve(V2(pts)).getPoints(n || 40), seg || 40);   // (a smooth curve through them)
    const tube = (pts, r, n) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(V3(pts)), n || 32, r, 12, false);
    const tor = (R, r, a, b, arc) => new THREE.TorusGeometry(R, r, a || 16, b || 40, arc);
    // (vertices at the same spot share their normal, so bevels and folds read round; not across a sharper fold than ang)
    const smooth = (g, ang) => {
      g = g.index ? g.toNonIndexed() : g;
      const P = g.attributes.position, n = P.count, fn = [], groups = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); fn.push(b.sub(a).cross(c.sub(a)).normalize().clone()); }
      for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
      const N = new Float32Array(n * 3), cosA = Math.cos(ang || 0.9), s = new THREE.Vector3();
      for (const list of groups.values()) for (const i of list) {
        const fi = fn[(i / 3) | 0]; s.set(0, 0, 0);
        for (const j of list) { const fj = fn[(j / 3) | 0]; if (fi.dot(fj) >= cosA) s.add(fj); }
        s.normalize(); N[i * 3] = s.x; N[i * 3 + 1] = s.y; N[i * 3 + 2] = s.z;
      }
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      return g;
    };
    const extr = (shape, depth, bev, segs) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.85, bevelSegments: segs || 6, curveSegments: 28 }); g.center(); return smooth(g); };
    // (a box with round edges: every vertex pushed out from a smaller box)
    const rbox = (w, h, d, r, n) => {
      const g = new THREE.BoxGeometry(w, h, d, n || 14, n || 14, n || 14), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
      const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
        v.sub(c).normalize(); N.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); P.setXYZ(i, v.x, v.y, v.z);
      }
      return g;
    };
    // (a shape: a star of n points, its tips rounded)
    const starShape = (R1, R2, n, round) => {
      const pts = [];
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, r = i % 2 ? R2 : R1; pts.push(new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r)); }
      const s = new THREE.Shape(), N = pts.length;
      for (let i = 0; i < N; i++) {
        const p = pts[i], A = p.clone().lerp(pts[(i + N - 1) % N], round), B = p.clone().lerp(pts[(i + 1) % N], round);
        if (i) s.lineTo(A.x, A.y); else s.moveTo(A.x, A.y);
        s.quadraticCurveTo(p.x, p.y, B.x, B.y);
      }
      s.closePath();
      return s;
    };
    // (something lying on a surface: turned so its up is the surface's way out)
    const onto = (o, nx, ny, nz) => { o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz).normalize()); return o; };
    const ink = mat('#16161e', { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }), shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blush = mat('#ff8fa8', { roughness: 0.7, clearcoat: 0 });
    // (metal: our scenes have nothing for it to reflect, so mostly its own colour, a little glow, a clear coat)
    const goldOf = (c, o) => mat(c || '#ffc23d', Object.assign({ metalness: 0.3, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1, emissive: '#4a2c00', emissiveIntensity: 0.35 }, o));
    const silver = mat('#c9d0d8', { metalness: 0.4, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12 });
    const t = new THREE.Group(), add = (...a) => { for (const o of a) t.add(o); };
    // (a pair of shiny black eyes, a little white light in each)
    const eyes = (x, y, z, r) => { for (const s of [-1, 1]) add(mesh(sph(r, 24, 16), ink, s * x, y, z, 0, s * 0.25, 0, 1, 1.18, 0.55), mesh(sph(r * 0.34, 12, 8), shine, s * x + r * 0.3, y + r * 0.42, z + r * 0.45)); };
    let hang = null;            // (one hung by a part of its own, not by a loop on its top: { p: a point on that part's middle line, r: its thickness, yaw })
    switch (look) {
      case 'duck': {
        const y = mat('#ffd23a', { roughness: 0.3 }), o = mat('#ff8a1f', { roughness: 0.28 });
        add(mesh(sph(0.2), y, 0, -0.1, -0.01, 0, 0, 0, 1.05, 0.78, 1.25),                        // body
          mesh(sph(0.09), y, 0, -0.02, -0.22, -0.7, 0, 0, 0.9, 1.25, 0.8),                       // the tail, up at the back
          mesh(sph(0.135), y, 0, 0.11, 0.09),                                                     // head
          mesh(sph(0.075), o, 0, 0.088, 0.215, 0.12, 0, 0, 1.25, 0.42, 1.05),                    // beak, upper and lower
          mesh(sph(0.062), mat('#ea6a0c', { roughness: 0.3 }), 0, 0.062, 0.205, 0.1, 0, 0, 1.1, 0.35, 0.95),
          mesh(sph(0.1), y, 0.17, -0.08, -0.03, 0, 0.2, -0.25, 0.38, 0.62, 1.0),                 // wings
          mesh(sph(0.1), y, -0.17, -0.08, -0.03, 0, -0.2, 0.25, 0.38, 0.62, 1.0),
          mesh(sph(0.028, 16, 12), blush, 0.1, 0.08, 0.17, 0, 0.5, 0, 1, 0.6, 0.4), mesh(sph(0.028, 16, 12), blush, -0.1, 0.08, 0.17, 0, -0.5, 0, 1, 0.6, 0.4));
        eyes(0.058, 0.145, 0.198, 0.024);
        break;
      }
      case 'dice': {
        const d = new THREE.Group(), pipM = mat('#1b1b26', { roughness: 0.2 }), f = 0.171, o = 0.085;
        d.add(mesh(rbox(0.34, 0.34, 0.34, 0.07, 18), mat('#fbfaf4', { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 })));
        // (each face's pips, opposite faces adding to 7: 1 front, 6 back, 2 top, 5 bottom, 3 right, 4 left)
        const L = { 1: [[0, 0]], 2: [[-o, o], [o, -o]], 3: [[-o, o], [0, 0], [o, -o]], 4: [[-o, -o], [-o, o], [o, -o], [o, o]], 5: [[-o, -o], [-o, o], [o, -o], [o, o], [0, 0]], 6: [[-o, -o], [-o, 0], [-o, o], [o, -o], [o, 0], [o, o]] };
        const face = (n, ax, s) => L[n].forEach(([a, b]) => {
          const p = ax === 'z' ? [a, b, s * f] : ax === 'y' ? [a, s * f, b] : [s * f, b, a];
          d.add(mesh(sph(0.032, 16, 12), pipM, p[0], p[1], p[2], 0, 0, 0, ax === 'x' ? 0.35 : 1, ax === 'y' ? 0.35 : 1, ax === 'z' ? 0.35 : 1));
        });
        face(1, 'z', 1); face(6, 'z', -1); face(2, 'y', 1); face(5, 'y', -1); face(3, 'x', 1); face(4, 'x', -1);
        d.rotation.set(0.32, 0.6, 0.15);
        add(d);
        break;
      }
      case 'donut': {
        const R = 0.16, r = 0.085;
        add(mesh(tor(R, r, 28, 64), mat('#d99a5b', { roughness: 0.6, clearcoat: 0.15 })));
        // the icing: the front of a slightly fatter ring, its edge running in drips
        const ic = tor(R, r * 1.07, 28, 64), P = ic.attributes.position;
        for (let i = 0; i < P.count; i++) { const th = Math.atan2(P.getY(i), P.getX(i)), lim = 0.012 * Math.sin(th * 9) + 0.006 * Math.sin(th * 23 + 1) - 0.004; if (P.getZ(i) < lim) P.setZ(i, lim); }
        ic.computeVertexNormals();
        add(mesh(ic, mat('#ff7ab8', { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 })));
        const sc = ['#ffffff', '#4fe6ff', '#ffe066', '#7dff8a', '#b45cff', '#ff8a3d'], sg = cyl(0.008, 0.008, 0.042, 8);
        for (let i = 0; i < 30; i++) {
          const th = i / 30 * Math.PI * 2 + Math.sin(i * 7.3) * 0.18, ph = 0.55 + 0.9 * ((i * 0.618) % 1), rr = r * 1.08;
          const n = new THREE.Vector3(Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph));
          const p = new THREE.Vector3(Math.cos(th) * R, Math.sin(th) * R, 0).addScaledVector(n, rr);
          const tng = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0).applyAxisAngle(n, i * 2.1);
          const s = mesh(sg, mat(sc[i % sc.length], { roughness: 0.3 }), p.x, p.y, p.z);
          s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tng.normalize());
          add(s);
        }
        break;
      }
      case 'acorn': {
        const cap = mat('#7a4f2a', { roughness: 0.75, clearcoat: 0.1 });
        add(mesh(latheS([[0, -0.27], [0.03, -0.25], [0.1, -0.17], [0.142, -0.06], [0.145, 0.03], [0.1, 0.06], [0, 0.065]], 40, 44), mat('#c98b4a', { roughness: 0.3, clearcoat: 0.8 })),
          mesh(sph(0.02, 12, 8), mat('#6b4423', { roughness: 0.6 }), 0, -0.268, 0),
          mesh(latheS([[0, 0.03], [0.12, 0.02], [0.165, 0.008], [0.178, 0.03], [0.168, 0.07], [0.125, 0.13], [0.06, 0.165], [0, 0.17]], 40, 44), cap),     // (outlines from the bottom up: top down draws them inside out)
          mesh(tube([[0, 0.16, 0], [0.008, 0.21, 0], [0.04, 0.25, 0.01]], 0.016, 16), mat('#5a3a1e', { roughness: 0.7, clearcoat: 0 })));
        // (the cap's little scales, in rows)
        const sg = sph(0.024, 12, 8), sm = mat('#8a5c33', { roughness: 0.8, clearcoat: 0 });
        [[0.168, 0.062, 18, 0.15], [0.14, 0.11, 14, 0.5], [0.09, 0.148, 9, 0.85]].forEach(([rad, y, n, up], j) => { for (let i = 0; i < n; i++) { const a = (i + j * 0.5) / n * Math.PI * 2; add(onto(mesh(sg, sm, Math.cos(a) * rad, y, Math.sin(a) * rad, 0, 0, 0, 1, 0.4, 1), Math.cos(a), up * 2, Math.sin(a))); } });
        break;
      }
      case 'cherry': {
        const red = mat('#c8102e', { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }), st = mat('#5a7a2a', { roughness: 0.55, clearcoat: 0 });
        const one = latheS([[0, -0.115], [0.07, -0.105], [0.118, -0.04], [0.115, 0.04], [0.07, 0.085], [0.028, 0.074], [0, 0.058]], 36, 44);
        add(mesh(one, red, -0.11, -0.15, 0.02), mesh(one, red, 0.12, -0.11, -0.02, 0.1, 0, -0.15, 0.92, 0.92, 0.92),
          mesh(tube([[-0.1, -0.09, 0.02], [-0.07, 0.02, 0.01], [-0.01, 0.15, 0]], 0.012, 20), st), mesh(tube([[0.12, -0.05, -0.02], [0.08, 0.05, -0.01], [0.0, 0.15, 0]], 0.012, 20), st),
          mesh(sph(0.022, 16, 12), st, 0, 0.152, 0));
        const leaf = new THREE.Shape(); leaf.moveTo(0, 0); leaf.bezierCurveTo(0.04, 0.055, 0.12, 0.065, 0.18, 0); leaf.bezierCurveTo(0.12, -0.05, 0.04, -0.045, 0, 0);
        add(mesh(extr(leaf, 0.004, 0.008, 3), mat('#3fae4a', { roughness: 0.4 }), 0.085, 0.175, 0.01, 0.3, 0, 0.35),
          mesh(tube([[0.0, 0.152, 0.012], [0.09, 0.18, 0.02], [0.17, 0.205, 0.03]], 0.004, 12), mat('#2f8a38', { roughness: 0.5 })));
        break;
      }
      case 'mush': {
        const cap = mat('#e01b2c', { roughness: 0.22, clearcoat: 0.9 }), cream = mat('#f6ecd8', { roughness: 0.55, clearcoat: 0.2 });
        add(mesh(latheS([[0, 0], [0.06, -0.002], [0.17, -0.012], [0.216, -0.02], [0.222, 0.02], [0.17, 0.1], [0.09, 0.155], [0, 0.17]], 48, 56), cap),
          mesh(new THREE.CircleGeometry(0.175, 48), mat('#ecd9b4', { roughness: 0.85, clearcoat: 0, side: THREE.DoubleSide }), 0, -0.008, 0, Math.PI / 2),
          mesh(latheS([[0, -0.27], [0.088, -0.262], [0.098, -0.2], [0.078, -0.1], [0.066, -0.01], [0, 0]], 30, 40), cream),
          mesh(tor(0.074, 0.014, 10, 36), mat('#efe2c6', { roughness: 0.6 }), 0, -0.06, 0, Math.PI / 2));
        const dg = sph(0.034, 16, 10);
        [[0, 1, 0], [0.5, 0.7, 0.5], [-0.55, 0.65, 0.45], [0.2, 0.55, -0.8], [-0.6, 0.6, -0.5], [0.85, 0.3, -0.1], [-0.85, 0.32, 0.05], [0.1, 0.4, 0.92]].forEach(([x, y, z]) => {
          const n = new THREE.Vector3(x, y, z).normalize(), p = new THREE.Vector3(n.x * 0.205, 0.02 + n.y * 0.15, n.z * 0.205);
          add(onto(mesh(dg, mat('#fff8ee', { roughness: 0.5 }), p.x, p.y, p.z, 0, 0, 0, 1, 0.32, 1), n.x, n.y * 1.4, n.z));
        });
        eyes(0.034, -0.12, 0.078, 0.016);
        add(mesh(sph(0.016, 12, 8), blush, 0.06, -0.145, 0.064, 0, 0.7, 0, 1, 0.6, 0.4), mesh(sph(0.016, 12, 8), blush, -0.06, -0.145, 0.064, 0, -0.7, 0, 1, 0.6, 0.4));
        break;
      }
      case 'star': case 'heart': {
        let s;
        if (look === 'star') s = starShape(0.27, 0.13, 5, 0.2);
        else { s = new THREE.Shape(); s.moveTo(0, -0.26); s.bezierCurveTo(-0.08, -0.17, -0.3, -0.06, -0.3, 0.08); s.bezierCurveTo(-0.3, 0.22, -0.16, 0.28, -0.08, 0.26); s.bezierCurveTo(-0.03, 0.25, 0, 0.2, 0, 0.17);
          s.bezierCurveTo(0, 0.2, 0.03, 0.25, 0.08, 0.26); s.bezierCurveTo(0.16, 0.28, 0.3, 0.22, 0.3, 0.08); s.bezierCurveTo(0.3, -0.06, 0.08, -0.17, 0, -0.26); }
        if (look === 'star') {
          add(mesh(extr(s, 0.05, 0.05, 6), goldOf()),
            mesh(extr(starShape(0.15, 0.072, 5, 0.22), 0.02, 0.02, 4), goldOf('#ffe7a0', { emissive: '#6a4a10' }), 0, 0, 0.06));
          eyes(0.042, 0.02, 0.098, 0.017);
          add(mesh(tor(0.03, 0.007, 8, 20, Math.PI), ink, 0, -0.022, 0.1, 0, 0, Math.PI));
        } else {
          add(mesh(extr(s, 0.05, 0.075, 8), mat('#ff2f55', { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 })),
            mesh(sph(0.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }), -0.14, 0.11, 0.1, 0, 0, 0.6, 1.5, 0.8, 0.3));
        }
        break;
      }
      case 'cactus': {
        const g = mat('#3fae4a', { roughness: 0.5, clearcoat: 0.3 }), pot = mat('#c8643c', { roughness: 0.65, clearcoat: 0.1 });
        add(mesh(lathe([[0, -0.3], [0.095, -0.3], [0.105, -0.295], [0.124, -0.15], [0.15, -0.148], [0.156, -0.14], [0.156, -0.1], [0.148, -0.094], [0.13, -0.1], [0.13, -0.11], [0, -0.11]], 44), pot),
          mesh(new THREE.CircleGeometry(0.13, 36), mat('#4a3020', { roughness: 0.9, clearcoat: 0 }), 0, -0.104, 0, -Math.PI / 2));
        // the body: a ribbed column, round at the top
        const body = latheS([[0, -0.11], [0.085, -0.11], [0.09, 0.0], [0.088, 0.09], [0.07, 0.15], [0.035, 0.18], [0, 0.185]], 32, 72), P = body.attributes.position;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), k = 1 + 0.08 * Math.cos(8 * Math.atan2(z, x)); P.setX(i, x * k); P.setZ(i, z * k); }
        body.computeVertexNormals();
        add(mesh(body, g),
          mesh(tube([[0.07, 0.0, 0], [0.15, 0.0, 0], [0.172, 0.05, 0], [0.172, 0.1, 0]], 0.038, 24), g), mesh(sph(0.038, 20, 14), g, 0.172, 0.1, 0),
          mesh(tube([[-0.07, -0.03, 0], [-0.14, -0.03, 0], [-0.16, 0.0, 0], [-0.16, 0.05, 0]], 0.034, 24), g), mesh(sph(0.034, 20, 14), g, -0.16, 0.05, 0));
        const sp = cone(0.005, 0.026, 6), sm = mat('#fffbe8', { roughness: 0.5 });
        for (let i = 0; i < 24; i++) { const a = (i % 8) / 8 * Math.PI * 2 + 0.2, y = -0.06 + Math.floor(i / 8) * 0.07; add(onto(mesh(sp, sm, Math.cos(a) * 0.098, y, Math.sin(a) * 0.098), Math.cos(a), 0.2, Math.sin(a))); }
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(mesh(sph(0.032, 16, 12), mat('#ff6fae', { roughness: 0.35 }), Math.cos(a) * 0.035, 0.192, Math.sin(a) * 0.035, 0, 0, 0, 1, 0.45, 1)); }
        add(mesh(sph(0.018, 12, 8), mat('#ffd23a'), 0, 0.2, 0));
        break;
      }
      case 'fish': {
        // (seen from its side: it swims along x, head at +x)
        const o = mat('#ff8a1f', { roughness: 0.22, clearcoat: 0.9 }), fin = mat('#ffb060', { roughness: 0.3, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
        const body = sph(0.2, 48, 32), P = body.attributes.position;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), k = x < 0 ? 1 + 0.55 * x / 0.2 : 1; P.setXYZ(i, x * 1.6, P.getY(i) * 0.92 * k, P.getZ(i) * 0.6 * k); }
        body.computeVertexNormals();
        const tail = new THREE.Shape(); tail.moveTo(0, 0); tail.bezierCurveTo(-0.08, 0.08, -0.15, 0.19, -0.21, 0.21); tail.bezierCurveTo(-0.17, 0.08, -0.17, -0.08, -0.21, -0.21); tail.bezierCurveTo(-0.15, -0.19, -0.08, -0.08, 0, 0);
        const dors = new THREE.Shape(); dors.moveTo(-0.13, 0); dors.bezierCurveTo(-0.09, 0.09, 0.03, 0.11, 0.1, 0.0); dors.lineTo(-0.13, 0);
        add(mesh(body, o), mesh(extr(tail, 0.01, 0.008, 3), fin, -0.405, 0, 0), mesh(extr(dors, 0.01, 0.008, 3), fin, -0.02, 0.2, 0),
          mesh(sph(0.06, 20, 14), fin, 0.07, -0.09, 0.1, 0.5, 0.6, 0, 1.3, 0.5, 0.25), mesh(sph(0.06, 20, 14), fin, 0.07, -0.09, -0.1, -0.5, -0.6, 0, 1.3, 0.5, 0.25),
          mesh(sph(0.15, 32, 20), mat('#ffd3a8', { roughness: 0.3, clearcoat: 0.8 }), 0.04, -0.055, 0, 0, 0, 0, 1.75, 0.55, 0.7),
          mesh(tor(0.02, 0.007, 8, 18), mat('#c44a10', { roughness: 0.4 }), 0.315, -0.02, 0, 0, Math.PI / 2, 0));
        for (const s of [-1, 1]) add(mesh(sph(0.045, 24, 16), mat('#ffffff', { roughness: 0.2 }), 0.19, 0.05, s * 0.08, 0, 0, 0, 1, 1, 0.5), mesh(sph(0.026, 16, 12), ink, 0.202, 0.052, s * 0.1), mesh(sph(0.009, 8, 6), shine, 0.21, 0.064, s * 0.113));
        t.rotation.y = 0.35;               // (its side to you, the way a weapon's side is seen: a little from behind)
        break;
      }
      case 'bulb': {
        add(mesh(latheS([[0, -0.29], [0.1, -0.27], [0.175, -0.17], [0.18, -0.07], [0.13, 0.03], [0.086, 0.08], [0.08, 0.1]], 48, 48),
          mat('#fff3b0', { emissive: '#ffd040', emissiveIntensity: 1.1, roughness: 0.06, transparent: true, opacity: 0.9, clearcoat: 1 })));
        const coil = [];
        for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 10; coil.push([-0.055 + 0.11 * i / 48, -0.13 + Math.sin(a) * 0.018, Math.cos(a) * 0.018]); }
        const wire = mat('#9aa1ab', { metalness: 0.4, roughness: 0.3 });
        add(mesh(tube(coil, 0.006, 160), new THREE.MeshBasicMaterial({ color: 0xffffff })),
          mesh(tube([[-0.055, -0.13, 0], [-0.04, -0.02, 0], [-0.03, 0.1, 0]], 0.004, 12), wire), mesh(tube([[0.055, -0.13, 0], [0.04, -0.02, 0], [0.03, 0.1, 0]], 0.004, 12), wire),
          mesh(latheS([[0, 0.09], [0.02, 0.07], [0.03, 0.1]], 10, 20), mat('#e8eef2', { roughness: 0.1, transparent: true, opacity: 0.6 })));
        // the screw: ridged metal, then the dark tip
        const thr = [[0.078, 0.1]];
        for (let i = 0; i < 6; i++) thr.push([i % 2 ? 0.078 : 0.088, 0.115 + i * 0.016]);
        thr.push([0.075, 0.2], [0.05, 0.215], [0, 0.22]);
        add(mesh(latheS(thr, 60, 40), silver), mesh(cyl(0.03, 0.035, 0.02, 20), mat('#22232a', { roughness: 0.5 }), 0, 0.225, 0));
        break;
      }
      case 'ghost': {
        const geo = latheS([[0, 0.22], [0.1, 0.205], [0.17, 0.14], [0.19, 0.04], [0.19, -0.08], [0.2, -0.17], [0.212, -0.2]], 48, 72), P = geo.attributes.position;
        for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < -0.1) P.setY(i, y + 0.04 * Math.sin(6 * Math.atan2(P.getZ(i), P.getX(i))) * (-0.1 - y) / 0.1); }
        geo.computeVertexNormals();
        const w = mat('#f6f8ff', { roughness: 0.3, emissive: '#3a4a7a', emissiveIntensity: 0.2, side: THREE.DoubleSide, clearcoat: 0.5 });
        add(mesh(geo, w), mesh(sph(0.05, 20, 14), w, 0.19, -0.02, 0.02, 0, 0, -0.5, 0.6, 1, 0.6), mesh(sph(0.05, 20, 14), w, -0.19, -0.02, 0.02, 0, 0, 0.5, 0.6, 1, 0.6),
          mesh(sph(0.032, 20, 14), ink, 0, -0.01, 0.188, 0, 0, 0, 0.9, 1.25, 0.45),
          mesh(sph(0.03, 16, 12), blush, 0.11, 0.02, 0.16, 0, 0.6, 0, 1, 0.6, 0.4), mesh(sph(0.03, 16, 12), blush, -0.11, 0.02, 0.16, 0, -0.6, 0, 1, 0.6, 0.4));
        eyes(0.065, 0.07, 0.178, 0.03);
        break;
      }
      case 'planet': {
        const pl = sph(0.17, 48, 32), P = pl.attributes.position, C = [], bands = ['#5a6fe0', '#8fa9ff', '#6d8dff', '#b7c6ff', '#6d8dff', '#4a5cc8'].map(lin);
        for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 0.17, b = bands[clamp(Math.floor((y + 1) / 2 * bands.length + Math.sin(P.getX(i) * 20) * 0.15), 0, bands.length - 1)]; C.push(b.r, b.g, b.b); }
        pl.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        const rg = new THREE.RingGeometry(0.22, 0.34, 72, 3), RP = rg.attributes.position, RC = [], rb = ['#ffd27a', '#ffe9b0', '#e8b45a'].map(lin);
        for (let i = 0; i < RP.count; i++) { const d = Math.hypot(RP.getX(i), RP.getY(i)), b = rb[clamp(Math.floor((d - 0.22) / 0.12 * 3), 0, 2)]; RC.push(b.r, b.g, b.b); }
        rg.setAttribute('color', new THREE.Float32BufferAttribute(RC, 3));
        add(mesh(pl, mat('#ffffff', { vertexColors: true, roughness: 0.45, clearcoat: 0.5 })),
          mesh(rg, mat('#ffffff', { vertexColors: true, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), 0, 0, 0, -Math.PI / 2 + 0.42, 0.25, 0),
          mesh(sph(0.042, 20, 14), mat('#d8dce6', { roughness: 0.7, clearcoat: 0 }), 0.25, 0.17, 0.06),
          mesh(sph(0.012, 8, 6), mat('#a9b0bf', { roughness: 0.8, clearcoat: 0 }), 0.27, 0.18, 0.093), mesh(sph(0.009, 8, 6), mat('#a9b0bf', { roughness: 0.8, clearcoat: 0 }), 0.24, 0.15, 0.098));
        break;
      }
      case 'rocket': {
        const white = mat('#f6f6f6', { roughness: 0.28 }), red = mat('#e8202e', { roughness: 0.3 });
        add(mesh(latheS([[0, -0.2], [0.06, -0.2], [0.095, -0.12], [0.105, 0.0], [0.095, 0.1], [0.06, 0.2], [0, 0.27]], 48, 48), white),
          mesh(latheS([[0.081, 0.13], [0.061, 0.2], [0.03, 0.252], [0, 0.274]], 24, 48), red, 0, 0, 0, 0, 0, 0, 1.03, 1.0, 1.03),
          mesh(tor(0.104, 0.009, 10, 48), red, 0, -0.09, 0, Math.PI / 2),
          mesh(tor(0.036, 0.01, 10, 32), silver, 0, 0.05, 0.1),
          mesh(sph(0.033, 24, 16), mat('#4fb8ff', { roughness: 0.05, clearcoat: 1, emissive: '#0a3a66', emissiveIntensity: 0.4 }), 0, 0.05, 0.096, 0, 0, 0, 1, 1, 0.5),
          mesh(latheS([[0.04, -0.255], [0.064, -0.25], [0.058, -0.23], [0.05, -0.2]], 12, 32), mat('#5a606c', { metalness: 0.35, roughness: 0.35, side: THREE.DoubleSide })),
          mesh(cone(0.045, 0.13, 20), new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 0, -0.315, 0, Math.PI), mesh(cone(0.026, 0.08, 16), new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0, -0.29, 0, Math.PI));
        const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0, 0.12); fin.bezierCurveTo(0.03, 0.08, 0.08, 0.02, 0.09, -0.05); fin.lineTo(0.05, -0.03); fin.lineTo(0, 0);
        const fg = extr(fin, 0.012, 0.006, 3);
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 6, f = mesh(fg, red, Math.sin(a) * 0.12, -0.14, Math.cos(a) * 0.12); f.rotation.y = a - Math.PI / 2; add(f); }
        break;
      }
      case 'skull': {
        const b = mat('#f1ead8', { roughness: 0.42 });
        const cr = sph(0.19, 48, 32), P = cr.attributes.position;
        for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = y < 0 ? 1 - 0.18 * (-y / 0.19) : 1; P.setXYZ(i, P.getX(i) * k, y * 0.95, P.getZ(i) * 1.05 * k); }
        cr.computeVertexNormals();
        add(mesh(cr, b), mesh(rbox(0.21, 0.11, 0.17, 0.045, 12), b, 0, -0.15, 0.03),
          mesh(sph(0.054, 24, 16), ink, -0.075, -0.01, 0.15, 0, -0.3, 0, 1, 1.12, 0.6), mesh(sph(0.054, 24, 16), ink, 0.075, -0.01, 0.15, 0, 0.3, 0, 1, 1.12, 0.6),
          mesh(sph(0.012, 8, 6), shine, -0.06, 0.01, 0.18), mesh(sph(0.012, 8, 6), shine, 0.09, 0.01, 0.18),
          mesh(cone(0.024, 0.045, 3), ink, 0, -0.075, 0.19, -0.2, 0, Math.PI));
        for (let i = 0; i < 4; i++) add(mesh(rbox(0.034, 0.045, 0.02, 0.008, 6), mat('#fffdf6', { roughness: 0.3 }), -0.057 + i * 0.038, -0.16, 0.118));
        break;
      }
      case 'crown': {
        const gold = goldOf(null, { side: THREE.DoubleSide });
        // the band: its top edge rising into five points
        const band = new THREE.CylinderGeometry(0.2, 0.175, 0.2, 100, 6, true), P = band.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i), th = Math.atan2(P.getZ(i), P.getX(i)), u = th / (Math.PI * 2) * 5, d = Math.abs(u - Math.round(u));        // (0 at a point, 0.5 between)
          const top = 0.03 + 0.17 * Math.pow(1 - 2 * d, 1.6);
          P.setY(i, -0.1 + (y + 0.1) / 0.2 * (top + 0.1));
        }
        band.computeVertexNormals();
        add(mesh(band, gold), mesh(tor(0.177, 0.016, 10, 56), gold, 0, -0.1, 0, Math.PI / 2), mesh(sph(0.16, 32, 20), mat('#b0102a', { roughness: 0.8, clearcoat: 0 }), 0, 0.0, 0, 0, 0, 0, 1, 0.5, 1));
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2, b = a + Math.PI / 5;
          add(mesh(sph(0.026, 16, 12), gold, Math.cos(a) * 0.2, 0.205, Math.sin(a) * 0.2),
            onto(mesh(new THREE.OctahedronGeometry(0.032), mat(['#ff3b5c', '#4fe6ff', '#7dff8a', '#4fe6ff', '#ff3b5c'][i], { roughness: 0.05, clearcoat: 1, flatShading: true }), Math.cos(b) * 0.188, -0.045, Math.sin(b) * 0.188, 0, 0, 0, 1, 0.6, 1), Math.cos(b), 0, Math.sin(b)));
        }
        t.rotation.x = 0.25;
        break;
      }
      case 'gem': {
        // a brilliant cut: the flat table, the crown, the girdle, the pavilion down to a point
        add(mesh(lathe([[0, -0.27], [0.2, -0.01], [0.206, 0.012], [0.15, 0.09], [0.085, 0.118], [0, 0.118]], 10),
          mat('#ff4fd8', { roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#6a0a5a', emissiveIntensity: 0.45, flatShading: true, transparent: true, opacity: 0.93 }), 0, 0, 0, 0.18, 0.3, 0),
          mesh(lathe([[0, -0.16], [0.12, 0.0], [0.08, 0.07], [0, 0.07]], 10), mat('#ffd6f6', { emissive: '#ff7ae6', emissiveIntensity: 0.6, roughness: 0.1, flatShading: true }), 0, 0, 0, 0.18, 0.3, 0));
        break;
      }
      case 'cube': {
        // (our cubes: the top lightest, each side its own shade)
        const g = rbox(0.3, 0.3, 0.3, 0.04, 16), N = g.attributes.normal, C = [], top = lin('#c9fbff'), side1 = lin('#4fe6ff'), side2 = lin('#1fb8d6');
        for (let i = 0; i < N.count; i++) { const ny = N.getY(i), nx = Math.abs(N.getX(i)), c = ny > 0.5 ? top : nx > Math.abs(N.getZ(i)) ? side2 : side1; C.push(c.r, c.g, c.b); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        add(mesh(g, mat('#ffffff', { vertexColors: true, roughness: 0.18, clearcoat: 1, emissive: '#0b5e70', emissiveIntensity: 0.3 }), 0, 0, 0, 0.5, 0.79, 0.12));
        break;
      }
      case 'trophy': {
        // (their ask, 2026-12-10: hung by one of its handles, not by a loop in its middle; its star flat on
        // the cup, not sunk into it at the top)
        const g = goldOf(null, { side: THREE.DoubleSide }), wood = mat('#4a3426', { roughness: 0.55, clearcoat: 0.4 });
        const Y0 = -0.2, prof = new THREE.SplineCurve(V2([[0, 0.0], [0.05, 0.0], [0.03, 0.03], [0.026, 0.07], [0.04, 0.11], [0.12, 0.17], [0.172, 0.26], [0.188, 0.36], [0.185, 0.4]])).getPoints(60);
        // (the cup's radius at a height, on the very curve it's turned from: what's fixed on it sits on it)
        const cupR = y => { y -= Y0; for (let i = prof.length - 1; i > 0; i--) { const a = prof[i - 1], b = prof[i]; if ((y - a.y) * (y - b.y) <= 0 && a.y !== b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); } return 0.18; };
        add(mesh(new THREE.LatheGeometry(prof, 48), g, 0, Y0, 0), mesh(tor(0.185, 0.012, 10, 48), g, 0, 0.2, 0, Math.PI / 2));
        // the handles: out of the cup's side under its rim, round, and back into it lower down (a little
        // ball where each end goes in)
        const hr = 0.017, sg = sph(hr, 16, 10);
        const handle = sx => new THREE.CatmullRomCurve3(V3([[sx * (cupR(0.15) - 0.006), 0.15, 0], [sx * 0.236, 0.166, 0], [sx * 0.276, 0.1, 0], [sx * 0.258, 0.03, 0], [sx * 0.198, -0.006, 0], [sx * (cupR(0) - 0.006), 0, 0]]));
        for (const sx of [-1, 1]) {
          const c = handle(sx), a = c.getPoint(0), b = c.getPoint(1);
          add(mesh(new THREE.TubeGeometry(c, 40, hr, 12, false), g), mesh(sg, g, a.x, a.y, a.z), mesh(sg, g, b.x, b.y, b.z));
        }
        add(mesh(rbox(0.25, 0.055, 0.19, 0.014, 8), wood, 0, -0.235, 0), mesh(rbox(0.19, 0.05, 0.15, 0.014, 8), wood, 0, -0.185, 0),
          mesh(rbox(0.1, 0.03, 0.01, 0.004, 4), g, 0, -0.235, 0.098));
        // the star on its front, bent round the cup: its back on the cup everywhere
        const st = extr(starShape(0.05, 0.022, 5, 0.18), 0.008, 0.006, 3), SP = st.attributes.position, sy = 0.07, R0 = cupR(sy);
        for (let i = 0; i < SP.count; i++) {
          const y = SP.getY(i) + sy, R = cupR(y) + 0.007 + SP.getZ(i), a = SP.getX(i) / R0;
          SP.setXYZ(i, Math.sin(a) * R, y, Math.cos(a) * R);
        }
        add(mesh(smooth(st), goldOf('#fff1b8', { emissive: '#6a5a20' })));
        hang = { curve: handle(1), r: hr };          // (by its right handle)
        break;
      }
      default: add(mesh(sph(0.2), mat('#f6f6f6')));
    }
    // sized to CHARM_BODY at its biggest
    const { R, r } = CHARM_RING, E = CHARM_EYE;
    t.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(t);
    const sz = bb.getSize(new THREE.Vector3()), size = CHARM_BODY / Math.max(sz.x, sz.y);
    const com = bb.getCenter(new THREE.Vector3());          // (where its weight is, near enough)
    if (!hang) t.scale.multiplyScalar(size);
    t.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(t);
    // its top, straight above its middle, found on the model itself (a crown's points, a heart's dip, the
    // top of a stalk): its little loop goes there
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    let topY = bb.max.y;
    { const ray = new THREE.Raycaster(new THREE.Vector3(cx, bb.max.y + 1, cz), new THREE.Vector3(0, -1, 0)), hits = ray.intersectObject(t, true);
      if (hits.length) topY = hits[0].point.y;
      else {        // (nothing right in the middle, a ring of a thing: the top nearest the middle)
        for (const dx of [0.03, -0.03, 0.06, -0.06, 0.1, -0.1]) { ray.ray.origin.set(cx + dx, bb.max.y + 1, cz); const h = ray.intersectObject(t, true)[0]; if (h) { topY = h.point.y; break; } }
      } }
    // the ring: one, of glass, eight-sided (their ask, as Rivals'), as wide as it is tall (their ask,
    // 2026-12-13: a circle, not an oval); its top at 0, where it hangs
    const rg = new THREE.TorusGeometry(R, r, 6, 8);
    rg.rotateZ(Math.PI / 8);                                      // (a flat side at the top and the bottom)
    const Rv = R * Math.cos(Math.PI / 8);                         // (its middle line's top, from its centre)
    const ring = new THREE.Mesh(rg, this.glass());
    ring.position.y = -Rv;
    ring.userData.ring = true;
    const g = new THREE.Group();
    const eyeTop = -2 * Rv + r + E.r;                             // (the charm's loop's top wire's middle: on the ring's bottom)
    const eye = new THREE.Mesh(new THREE.TorusGeometry(E.R, E.r, 10, 28), this.hookMat());
    eye.rotation.y = Math.PI / 2;                                 // (across the ring, as chain links)
    eye.userData.eye = true;
    eye.position.y = eyeTop - E.R;
    if (hang) {
      // hung by that part, the loop through it: tipped so its weight hangs straight under where it rests on
      // the loop, as it would (the part's highest point, once tipped). (pose: icon() stands it up)
      const pts = hang.curve.getPoints(120), pose = new THREE.Group();
      let p = pts.reduce((a, b) => b.distanceTo(com) > a.distanceTo(com) ? b : a);
      for (let k = 0; k < 6; k++) { const up = p.clone().sub(com).normalize(); p = pts.reduce((a, b) => b.dot(up) > a.dot(up) ? b : a); }
      const d = com.clone().sub(p);
      t.rotation.z = -Math.PI / 2 - Math.atan2(d.y, d.x);
      pose.scale.setScalar(size);
      t.userData.pose = pose.userData.pose = true;
      eye.userData.link = true;
      pose.add(t);
      pose.updateMatrixWorld(true);
      const hp = t.localToWorld(p.clone());
      pose.position.set(-hp.x, eyeTop - 2 * E.R + E.r + hang.r * size - hp.y, -hp.z);
      g.add(ring, eye, pose);
      pose.updateMatrixWorld(true);
      const pb = new THREE.Box3().setFromObject(pose);
      g.userData.hd = Math.max(-pb.min.z, pb.max.z, E.R);
    } else {
      // the charm under its loop, the loop's bottom sunk into its top
      t.position.x -= cx; t.position.z -= cz;
      t.position.y += eyeTop - 2 * E.R + E.r * 0.6 - topY;
      g.add(ring, eye, t);
      g.userData.hd = Math.max(-bb.min.z + cz, bb.max.z - cz, E.R);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.ring; o.receiveShadow = false; o.userData.charm = true; } });     // (charm: wraps leave it be)
    return g;
  },

  // ------------------------------------------------------------ on a weapon
  /** the AK's length (a charm's size goes by it, on every weapon alike) */
  akLen() {
    if (this._akLen) return this._akLen;
    const p = Assets.weaponParts(WEAPON_DEFS.ak.model), g = new THREE.Group();
    for (const k in p) g.add(p[k]);
    g.updateMatrixWorld(true);
    const s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    return (this._akLen = Math.max(s.x, s.y, s.z) || 1);
  },
  /** where a weapon's charm hangs (cached): { host: the part it's on ('body', or 'pin': a grenade's pull
      ring), p: the point there, in that part's own space (a hook's plate, or the top of the ring on the
      pull ring), out: the way out of the weapon there, face: the way the charm faces, mount: 'hook' |
      'pin' | 'thru' (the ring through the weapon itself), s: the charm's size there, sticks: [[depth, how far the weapon sticks out past p], ...] at
      depths under p (so it hangs clear of it) }. A gun: on its left side (the side you see in first
      person and in the menus), toward the back and up near the top, found on the model itself; the
      Knife: through its guard, by the spine (mount 'thru': no hook); the Daggers: through the hole by the guard;
      the Bow: round the arrow's shaft by its head; a grenade or a flashbang: from the bottom of the pin's
      pull ring (their ask, 2026-12-10); the Fists: the right forearm. The same size on every weapon
      (CHARM_SIZE of the AK's length) */
  pointFor(id) {
    if (this.points[id]) return this.points[id];
    const def = WEAPON_DEFS[id];
    // (the Fists: from the side of the forearm, just behind the fist (measured): first person's arm is 0.3
    // thick, from the fist back along +z, seen from behind: its left side, toward the middle of the
    // screen; the body's arm points down -y, its outside +x, 0.24 out)
    if (!def || !def.model) return (this.points[id] = { fists: true,
      vm: { j: 'VM_R_Hand', p: new THREE.Vector3(-0.15, 0.06, 0.16), out: new THREE.Vector3(-1, 0, 0) },
      r15: { j: 'RightHand', p: new THREE.Vector3(0.24, 0.12, 0), out: new THREE.Vector3(1, 0, 0) } });
    const parts = Assets.weaponParts(def.model), body = parts && parts.body;
    if (!body) return (this.points[id] = null);
    body.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(body), size = bb.getSize(new THREE.Vector3()), L = Math.max(size.x, size.y, size.z);
    const lerp = (a, b, k) => a + (b - a) * k, Lc = this.akLen() * CHARM_SIZE;
    const ray = new THREE.Raycaster(), hitAt = (f, d) => { ray.set(f, d); ray.far = L * 3; const h = ray.intersectObject(body, true)[0]; return h ? h.point : null; };
    let P, dir, host = body, mount = 'hook', face = null, turn = false, rod = 0, fit = 0, box = null;
    if (def.cls === 'grenade' && parts.pin) {
      // (the pull ring's lowest point: the glass ring goes through it there, its top resting on the
      // pull ring's wire)
      const pin = parts.pin, v = new THREE.Vector3(), pts = [];
      pin.updateMatrixWorld(true);
      pin.traverse(m => { if (m.isMesh) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) pts.push(v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).clone()); } });
      if (!pts.length) return (this.points[id] = null);
      let low = pts[0];
      for (const q of pts) if (q.y < low.y) low = q;
      let top = low.y;
      for (const q of pts) if (Math.hypot(q.x - low.x, q.z - low.z) < 0.012 && q.y < low.y + 0.03) top = Math.max(top, q.y);
      const wire = clamp((top - low.y) / 2, 0.002, 0.012);
      P = low.clone(); P.y += 2 * wire + CHARM_RING.r * Lc;
      const o = new THREE.Vector3(low.x - (bb.min.x + bb.max.x) / 2, 0, low.z - (bb.min.z + bb.max.z) / 2);
      if (o.lengthSq() < 1e-8) o.set(-1, 0, 0);
      o.normalize();
      dir = o.clone().negate();
      host = pin; mount = 'pin';
      // (the glass ring across the pull ring, as chain links: the pull rings stand on the weapon's left
      // side, so the charm faces out of that side)
      face = new THREE.Vector3(-1, 0, 0);
    } else {
      let from;
      // (the Knife: through its guard itself, the ring's wire just inside the guard's left face by its top
      // end, the spine's side, and no hook (their ask, 2026-12-14, a second Rivals picture: "no extra thing
      // to hang the transparent ring" and "not at handle"; it had hung from a hook on the handle under the
      // guard). The model: the pommel at +z, the spine up, the guard standing just proud of the spine, so
      // its top is the model's highest part: its middle along the knife is where that top is)
      if (def.cls === 'knife') {
        const v = new THREE.Vector3();
        let zs = 0, n = 0;
        body.traverse(m => { if (m.isMesh) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); if (v.y > bb.max.y - 0.004) { zs += v.z; n++; } } } });
        dir = new THREE.Vector3(1, 0, 0);
        from = new THREE.Vector3(bb.min.x - L, bb.max.y - CHARM_RING.r * Lc - 0.004, n ? zs / n : lerp(bb.max.z, bb.min.z, 0.39));
        const H = hitAt(from, dir);
        P = H ? H.addScaledVector(dir, CHARM_RING.r * Lc) : from.clone().addScaledVector(dir, L);
        mount = 'thru'; face = new THREE.Vector3(-1, 0, 0);
      } else if (def.cls === 'daggers') {
        // (the Daggers: the ring through the hole in the right dagger's handle by its collar (their picture), round
        // the bar along the handle's side beside that hole, as a key ring through a key; no hook, as the Knife's.
        // The usual ring is smaller than the handle is thick, so it went into it (their note, 2026-12-14: "ring
        // should not sink in handle"): it's a ring round a rod, as the Bow's on its arrow (rodSplit), made wide
        // enough to go round that bar (charm: the bar's middle; charmBar: its half sizes, x its thickness, y across
        // the handle: new_weapons.py), turning round it to hang, resting on the bar's two top edges (box: rodHang))
        const pt = Assets.points(def.model), c = pt.charm, cb = pt.charmBar;
        if (!c || !cb) return (this.points[id] = null);
        P = c.clone();
        dir = new THREE.Vector3(0, 0, 1);              // (the bar's way: along the handle)
        rod = Math.hypot(cb.x, cb.y); fit = 1.12;
        box = { a: Math.abs(cb.y), b: Math.abs(cb.x), ea: new THREE.Vector3(0, 1, 0), eb: new THREE.Vector3(1, 0, 0) };
        mount = 'thru'; face = new THREE.Vector3(1, 0, 0);
      } else if (def.cls === 'bow') {
        // (the Bow: on the arrow, not the bow (their calls, 2026-12-14, with pictures: "the charm is actually on
        // the arrow's top but lower and not on the bow", then "the charm should be upper and the transparent ring
        // should be just hang there"): its ring round the shaft just behind the head, hanging on it, the shaft
        // through its top and the charm under it. Where it hangs from (P) is the shaft's middle line there (the
        // model's point), so it swings round the shaft as a ring on a rod does; rod: the shaft's radius (hangOn
        // widens the ring to hang loose round it). It goes with the arrow, back as it's drawn and away when it's
        // shot, back with the next. First person's faces you, down the arrow; on a body and in the menu it faces
        // out of the bow's side, the ring turned to stay round the shaft (r15 and show below))
        const pt = Assets.points(def.model), c = pt.charm;
        if (!c || !pt.charmTop || !parts.mag) return (this.points[id] = null);
        host = parts.mag;
        P = c.clone(); rod = pt.charmTop.y - c.y;
        // (down the shaft, from its point back to its nock: straight ahead, along the grip's left side)
        dir = pt.nock && pt.muzzle ? new THREE.Vector3().subVectors(pt.nock, pt.muzzle).normalize() : new THREE.Vector3(0, 0, 1);
        mount = 'thru'; face = dir.clone();
      } else {
        // (a gun: toward the middle, so first person sees it: from the back, 45% of the way for the long
        // ones; a pistol's halfway along, in front of the hand that holds it. The RPG's tube rides on the
        // shoulder, its back half below the view and the left arm across the rest: at its front end, high
        // on its side, just ahead of that hand)
        const launcher = def.cls === 'launcher', along = launcher ? 0.97 : def.slot === 0 ? 0.45 : 0.5;
        from = new THREE.Vector3(bb.min.x - L, lerp(bb.min.y, bb.max.y, launcher ? 0.8 : def.slot === 0 ? 0.66 : 0.72), lerp(bb.max.z, bb.min.z, along));
        dir = new THREE.Vector3(1, 0, 0);
        // (the RPG: high on its tube's side, measured from the tube itself: its axis the muzzle's height, its
        // radius where the ray along it meets it. Its tall front sight makes its box much taller than the tube,
        // so 80% of the box's height went over the tube and the hook hung in the air: their picture, 2026-12-14)
        const mz = launcher && Assets.points(def.model).muzzle;
        if (mz) {
          const H0 = hitAt(new THREE.Vector3(bb.min.x - L, mz.y, from.z), dir), r = H0 ? Math.max(0.01, mz.x - H0.x) : 0;
          if (r) from.y = mz.y + 0.68 * r;
        }
      }
      if (!P) P = hitAt(from, dir) || from.clone().addScaledVector(dir, L);      // (missed: the side of its box)
    }
    // anything below it sticking out further than where it hangs (a grenade's round body, a magazine):
    // how far, at a few depths, so it hangs out far enough to clear that, as a charm on a ball rests on
    // the ball (put() works out the lean for each charm: its size, its hook)
    host.updateMatrixWorld(true);
    const ws = host.getWorldScale(new THREE.Vector3()).x || 1;
    const rec = (P, dir, face, mount, turn) => {
      const side = new THREE.Vector3(-dir.z, 0, dir.x), sticks = [];
      for (const k of [0.3, 0.55, 0.8, 1]) for (const w of [-0.3, 0, 0.3]) {
        const f = P.clone().addScaledVector(dir, -L); f.y -= k * Lc; f.addScaledVector(side, w * Lc);
        const H = hitAt(f, dir);
        if (!H) continue;
        const stick = P.clone().sub(H).dot(dir);
        if (stick > -Lc) sticks.push([k * Lc, stick]);
      }
      const local = host.worldToLocal(P.clone()), out = host.worldToLocal(P.clone().sub(dir)).sub(local).normalize();
      const lf = face ? host.worldToLocal(P.clone().add(face)).sub(local).normalize() : null;
      // (a ring round a rod: the rod's radius in the charm's units, the rod's way in the part's; no lean out from
      // a side (it hangs from the rod, nothing beside it), held from swinging far along the rod (update))
      if (rod) {
        const ax = v => host.worldToLocal(P.clone().add(v)).sub(local).normalize();
        return { host: host === body ? 'body' : host === parts.mag ? 'mag' : 'pin', p: local, out: null, face: lf, mount, turn: !!turn, sticks: null, s: Lc / ws, Lc,
          rod: rod / Lc, fit, axis: out.clone().negate(), box: box ? { a: box.a / Lc, b: box.b / Lc, ea: ax(box.ea), eb: ax(box.eb) } : null };
      }
      return { host: host === body ? 'body' : host === parts.mag ? 'mag' : 'pin', p: local, out, face: lf, mount, turn: !!turn, sticks, s: Lc / ws, Lc };
    };
    const at = rec(P, dir, face, mount, turn);
    // (the RPG on a body, 2026-12-14: its tube rides on the right shoulder, its left side against the head and
    // the left arm reaching across to its front end, where that hand holds it: hidden from every side there.
    // A body's hangs from the tube's right side, out where everyone sees it, 80% of the way along, ahead of
    // the hand on its grip; first person keeps the left side, the side it sees)
    if (def.cls === 'launcher') {
      const d2 = new THREE.Vector3(-1, 0, 0), f2 = new THREE.Vector3(bb.max.x + L, lerp(bb.min.y, bb.max.y, 0.66), lerp(bb.max.z, bb.min.z, 0.8));
      // (its height from the tube, as the other's above: the sights make the box much taller than the tube)
      const mz = Assets.points(def.model).muzzle;
      if (mz) {
        const H0 = hitAt(new THREE.Vector3(f2.x, mz.y, f2.z), d2), r = H0 ? Math.max(0.01, H0.x - mz.x) : 0;
        if (r) f2.y = mz.y + 0.6 * r;
      }
      at.r15 = rec(hitAt(f2, d2) || f2.clone().addScaledVector(d2, L), d2, null, 'hook');
    }
    // (the Bow on a body: facing out of its side, where everyone sees it, the ring turned to stay round the arrow;
    // in the menu, out of the side its camera sees, the left, as the guns')
    if (def.cls === 'bow') { at.r15 = rec(P, dir, new THREE.Vector3(1, 0, 0), 'thru', true); at.show = rec(P, dir, new THREE.Vector3(-1, 0, 0), 'thru', true); }
    return (this.points[id] = at);
  },
  /** where a charm goes on an attached weapon: { host: the part or joint it hangs from, p: the point
      there, s: its size there, out, face, mount, sticks, Lc, spare: the pulled pin's copy in the other
      hand (a grenade's) } (null: nowhere) */
  spot(att) {
    const at = att && this.pointFor(att.id);
    if (!at) return null;
    if (!at.fists) {
      // (a body's own point, where it has one: the RPG's, the Bow's; the menu's (no rig), where it has one: the Bow's)
      const host = att.parts && att.parts[at.host], a = !att.rig && at.show ? at.show : at.r15 && att.rig && att.rig.type === 'r15' ? at.r15 : at;
      return host ? { host, p: a.p, s: a.s, out: a.out, face: a.face, mount: a.mount, turn: a.turn, sticks: a.sticks, Lc: a.Lc, rod: a.rod || 0, fit: a.fit || 0, box: a.box || null, axis: a.axis || null, spare: at.host === 'pin' ? att.parts.spare || null : null } : null;
    }
    const rig = att.rig, type = rig && rig.type === 'r15' ? 'r15' : 'vm', fr = rig && at[type], host = fr && rig.joints && rig.joints[fr.j];
    if (!host) return null;
    // (the Fists': the size a gun's would be on that rig: its weapons ride its grip joint, a body's at
    // tpAttach's scale)
    const wj = rig.joints[PART_JOINTS[type].body], v = this._v;
    const k = (type === 'r15' ? Assets.data.tpAttach.scale : 1) * (wj ? wj.getWorldScale(v).x : 1) / (host.getWorldScale(v).x || 1);
    return { host, p: fr.p, s: this.akLen() * CHARM_SIZE * k, out: fr.out, face: null, mount: 'arm', sticks: null, Lc: 1 };
  },
  /** put a charm (a look, or null: none) on an attached weapon (attachWeapon's, or { id, parts, rig });
      vm: the first-person one (its own scene: gravity turns with the camera) */
  put(att, look, vm) {
    if (!att) return;
    for (const key of ['charm', 'charm2']) {
      const c = att[key];
      if (c) { if (c.root.parent) c.root.parent.remove(c.root); this.live.delete(c); att[key] = null; }
    }
    if (!look || !CHARM_LOOKS[look]) return;
    const sp = this.spot(att);
    if (!sp) return;
    att.charm = this.hangOn(att, sp.host, sp, look, vm);
    // (a grenade's: on the pin, and on the pulled pin in the other hand too, which only shows once it's
    // pulled: the charm goes with the pin)
    if (sp.spare) att.charm2 = this.hangOn(att, sp.spare, sp, look, vm);
  },
  /** one charm on one part: the hook (a weapon's), the ring and the charm, swinging (update) */
  hangOn(att, host, sp, look, vm) {
    const root = new THREE.Group(), model = this.model(look), hang = new THREE.Group(), hd = model.userData.hd || 0.2;
    root.position.copy(sp.p); root.scale.setScalar(sp.s);
    // (a ring through a hole in the side it faces out of, or round a rod across it: turned a quarter, the
    // charm's own loop with it (not one through a part of the charm), so it goes through: the Daggers' handle,
    // the Bow's arrow on a body)
    if (sp.turn && !sp.rod) model.traverse(o => { if (o.userData.ring || (o.userData.eye && !o.userData.link)) o.rotation.y += Math.PI / 2; });
    const yawOf = d => Math.atan2(d.x, d.z);
    const face = sp.face || sp.out, yaw = yawOf(face);
    // (its lean out from the weapon, in the charm's units: hooked, the hook holds it out this far)
    let reach = 0;
    if (sp.mount === 'hook') {
      reach = clamp(hd * 0.6 + 0.05, 0.14, 0.3);                // (short, as Rivals' hook: a big charm leans out the rest of the way)
      const hook = this.hookModel(reach);
      hook.rotation.y = yawOf(sp.out);
      root.add(hook);
      this.hookHang(reach, hang.position).applyAxisAngle(this._up || (this._up = new THREE.Vector3(0, 1, 0)), hook.rotation.y);
    }
    // (round a rod: the ring on the rod, the rest hanging from it (rodSplit))
    const rr = sp.rod ? this.rodSplit(model, sp.rod, hang, sp.fit) : null;
    if (rr) root.add(hang, rr.drop); else { hang.add(model); root.add(hang); }
    host.add(root);
    if (vm) root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    // how far out it must lean to clear the weapon under it: the weapon's sticks less the hook's reach,
    // plus its own half depth (a charm against an arm: just that)
    let lean = CHARM_OUT;
    const need = (stick, depth) => { if (stick > 0 && depth > 0) lean = Math.max(lean, Math.asin(Math.min(0.94, stick / depth))); };
    const dTop = (2 * CHARM_RING.R + 2 * CHARM_EYE.R) * sp.Lc;         // (the charm's top, under where it hangs)
    if (sp.sticks) for (const [depth, stick] of sp.sticks) need(stick - reach * sp.Lc + (hd + 0.03) * sp.Lc, Math.max(depth, dTop + 0.3 * sp.Lc));
    if (sp.mount === 'arm') need(hd + 0.03, 2 * CHARM_RING.R + 2 * CHARM_EYE.R + 0.3);
    const c = { att, root, hang, look, vm: !!vm, out: sp.out || null, min: Math.sin(lean), yaw, dir: new THREE.Vector3(0, -1, 0), vel: new THREE.Vector3(), prev: new THREE.Vector3(), pv: new THREE.Vector3(), init: false, t: Math.random() * 10,
      rr: rr && sp.axis ? Object.assign(rr, { axis: sp.axis.clone(), box: sp.box || null }) : null };
    // (round a rod, a charm hung by one of its own parts faces along the rod: its loop, which goes through that
    // part, has to go across the ring)
    if (c.rr && c.rr.link) { const a = c.rr.axis; c.yaw = yawOf(a.dot(face) < 0 ? a.clone().negate() : a); }
    this.live.add(c);
    return c;
  },
  /** a charm on a ring round a rod of radius `rod` (the charm's units: the Bow's arrow), in two: the ring (into
      `hang`), on the rod, its top wire resting on the rod's top, a little wider than the usual ring so the rod goes
      through it with a little room (its inside, across its flats, 1.5 times the rod's radius); and the rest (drop:
      the charm's loop and the charm), hung from the ring's bottom wire, its origin there. update turns the ring
      round the rod, always square across it, and lets the rest hang straight down from it, the loop across the
      ring as chain links. -> { drop, eye: the loop (if it's free to turn: not through a part of the charm), link:
      it isn't, yb: the ring's bottom wire, under the rod's middle (hang's origin) }
      (their calls, 2026-12-14, with pictures: "the transparent ring should be just hang there", then "should be
      perfectly on the arrow and the iron ring that connect the transparent ring looks unatural ... it should be
      drop down": it had all hung as one piece, the ring tipped with the arrow and the loop and the charm with it) */
  rodSplit(model, rod, hang, fit) {
    // (fit: the ring's inside over the rod's radius: 1.5 round the Bow's arrow, less round the Daggers' bar (rod: its
    // half diagonal), which it only has to clear)
    const r = CHARM_RING.r, cs = Math.cos(Math.PI / 8), Rs = CHARM_RING.R * cs;
    const R = Math.max(CHARM_RING.R, ((fit || 1.5) * rod + r) / cs), Rv = R * cs, yt = rod + r;
    if (!this.rodRings) this.rodRings = {};
    const key = R.toFixed(4);
    if (!this.rodRings[key]) { const g = new THREE.TorusGeometry(R, r, 6, 8); g.rotateZ(Math.PI / 8); this.rodRings[key] = g; }
    const drop = new THREE.Group();
    let eye = null, link = false, ring = null;
    for (const o of model.children.slice()) {
      if (o.userData.ring) { o.geometry = this.rodRings[key]; o.position.set(0, yt - Rv, 0); o.rotation.set(0, 0, 0); hang.add(o); ring = o; continue; }
      o.position.y += 2 * Rs;                 // (from the usual ring's bottom wire)
      if (o.userData.eye) { if (o.userData.link) link = true; else eye = o; }
      drop.add(o);
    }
    drop.scale.copy(model.scale);
    return { drop, eye, link, yb: yt - 2 * Rv, p: new THREE.Vector3(0, -1, 0), ring, Rv, rho: Rv - r };
  },
  /** a charm round a rod (rodSplit), hanging `ld` (the way down it swings to, in its weapon's own space): the
      ring turned round the rod to hang that way as near as it can (square across the rod: `ld` without its part
      along the rod), the rest hanging straight that way from the ring's bottom, a little twist on it, its loop
      across the ring */
  rodHang(c, ld) {
    const rr = c.rr, a = rr.axis, p = this._v2 || (this._v2 = new THREE.Vector3());
    p.copy(ld).addScaledVector(a, -ld.dot(a));
    if (p.lengthSq() > 1e-6) rr.p.copy(p.normalize());       // (the rod straight up and down: as it was)
    const y = this._v3 || (this._v3 = new THREE.Vector3()), x = this._v4 || (this._v4 = new THREE.Vector3()), m = this._m4 || (this._m4 = new THREE.Matrix4());
    y.copy(rr.p).negate(); x.crossVectors(y, a);
    c.hang.quaternion.setFromRotationMatrix(m.makeBasis(x, y, a));
    if (rr.box && rr.ring) {
      // (round a flat bar, not a round rod: the ring rests on the bar's two top edges, as low as it can go with all
      // of the bar inside it. s: how far the bar reaches up from its middle (the way it hangs, across the bar);
      // the ring's middle that far under the bar's middle that its inside goes through the top corners)
      const B = rr.box, sh = B.a * Math.abs(rr.p.dot(B.ea)) + B.b * Math.abs(rr.p.dot(B.eb));
      const d = Math.sqrt(Math.max(0, sh * sh + rr.rho * rr.rho - B.a * B.a - B.b * B.b)) - sh;
      rr.ring.position.set(0, -d, 0);
      rr.yb = -(d + rr.Rv);
    }
    rr.drop.position.copy(rr.p).multiplyScalar(-rr.yb);
    rr.drop.quaternion.setFromUnitVectors(this._d.set(0, -1, 0), ld);
    rr.drop.rotateY(c.yaw + Math.sin(c.t * 1.4) * 0.25 + c.vel.x * 0.12);
    if (rr.eye) {
      // (the loop: across the ring, the way down and the rod in its plane; in the charm's own space)
      const n = x.crossVectors(ld, a);
      if (n.lengthSq() > 1e-6) {
        n.normalize().applyQuaternion(this._q2b.copy(rr.drop.quaternion).invert());
        rr.eye.quaternion.setFromUnitVectors(this._d.set(0, 0, 1), n);
      }
    }
  },
  /** every frame: each charm swings like a pendulum from where its ring hangs, pulled down (in first
      person: down as the camera sees it) and thrown about by how its weapon moves; a little twist on its
      ring. Never into its weapon: it hangs at least CHARM_OUT out from the side it's on, more where the
      weapon sticks out below it (put's lean). The hook stays put on the weapon */
  update(dt) {
    if (!this.live.size || !(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    const v = this._v, a = this._a, q = this._q, q2 = this._q2;
    for (const c of this.live) {
      let top = c.root;
      while (top.parent) top = top.parent;
      if (!top.isScene) { this.live.delete(c); continue; }           // (its weapon was put away)
      c.hang.updateMatrixWorld(true);
      c.hang.getWorldPosition(v);
      // first person: where that is in the world, through your eyes (the first-person camera never moves, so
      // its scene is what you see). Turning the camera carries it round, so it swings as you turn (their
      // ask, 2026-12-10), and as you run, stop and jump; the arms' own moves still count too
      if (c.vm) v.applyQuaternion(World.camera.quaternion).add(World.camera.position);
      // (a jump of the camera, not a move: a respawn, a teleport. No fling from it)
      if (!c.init || v.distanceToSquared(c.prev) > 9) { c.prev.copy(v); c.pv.set(0, 0, 0); c.init = true; }
      a.copy(v).sub(c.prev).divideScalar(dt);                          // its speed now
      const acc = c.pv.clone().sub(a).divideScalar(-dt).clampLength(0, 70);   // (and how that changed)
      c.pv.copy(a); c.prev.copy(v);
      const g = this._d.set(0, -1, 0);
      // (first person: down, and that push, as the camera sees them)
      // A turn swings it out away from you (round the turn), which you barely see from behind it: that
      // part counts a fifth, so a turn reads as a swing to the side, then back as you stop (tested
      // 2026-12-10: turning hard it had leaned 73% straight away from the camera)
      if (c.vm) { q.copy(World.camera.quaternion).invert(); g.applyQuaternion(q); acc.applyQuaternion(q); acc.z *= 0.22; acc.x *= 1.25; }
      // where it's pulled: down, minus the push of the weapon speeding up (a scale to the hand's size)
      const want = g.multiplyScalar(9.8).addScaledVector(acc, -0.55).normalize();
      c.vel.addScaledVector(want.sub(c.dir), 70 * dt);
      c.vel.multiplyScalar(Math.exp(-5.5 * dt));
      c.dir.addScaledVector(c.vel, dt).normalize();
      c.root.getWorldQuaternion(q2);
      if (c.out) {
        const n = this._n.copy(c.out).applyQuaternion(q2), d = c.dir.dot(n), min = c.min;
        // (it knocks against the weapon's side and bounces back a little: it used to stop dead there, so
        // turning one way swung it and the other way it hardly moved)
        if (d < min) { c.dir.addScaledVector(n, min - d).normalize(); const vn = c.vel.dot(n); if (vn < 0) c.vel.addScaledVector(n, -vn * 1.45); }
      }

      // hang that way, as its weapon sees it (so it keeps facing out of the weapon's side as that turns)
      c.t += dt;
      if (c.rr) { this.rodHang(c, this._a.copy(c.dir).applyQuaternion(q2.invert())); continue; }
      c.hang.quaternion.setFromUnitVectors(this._d.set(0, -1, 0), this._a.copy(c.dir).applyQuaternion(q2.invert()));
      c.hang.rotateY(c.yaw + Math.sin(c.t * 1.4) * 0.25 + c.vel.x * 0.12);
    }
  }
};
