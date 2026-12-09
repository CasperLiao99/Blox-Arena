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
/* a charm's size (their ask, 2026-12-10: "too big for the weapon"; Rivals' are small, a ring and a
   trinket about a twentieth of a rifle): the two together CHARM_SIZE of the AK's length, the same on
   every weapon. In the charm's own units (it's 1 tall): the ring (its radius, its thickness) and the
   trinket under it (at its biggest) */
const CHARM_SIZE = 0.06;
const CHARM_RING = { R: 0.13, r: 0.034 };
const CHARM_BODY = 0.68;
const CHARM_OUT = 0.06;            // (radians) the least it hangs out from the weapon's side: never into it
const CHARM_FROM_BOTTOM = ['grenade'];   // (round under where its side would hold one: these hang from their bottom)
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
const BOX_IDS = Object.keys(BOXES);

const Charms = {
  models: {}, icons: {}, finSrcs: {}, points: {}, live: new Set(),
  _v: new THREE.Vector3(), _a: new THREE.Vector3(), _q: new THREE.Quaternion(), _q2: new THREE.Quaternion(), _d: new THREE.Vector3(0, -1, 0), _n: new THREE.Vector3(),

  // ------------------------------------------------------------ what's in a box, the Daily Shop
  /** everything a box can give: [{ cat: 'wrap'|'charm'|'fin', id, r }] (looks only from the box's set) */
  pool(boxId) {
    const b = BOXES[boxId];
    if (!b) return [];
    if (b.kind === 'wrap') return WRAPS.filter(w => w.shop && b.looks.includes(w.look)).map(w => ({ cat: 'wrap', id: w.id, r: w.r }));
    if (b.kind === 'charm') return CHARMS.filter(c => !c.pass).map(c => ({ cat: 'charm', id: c.id, r: c.r }));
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
      for a different weapon; new every day, and each player's own): one of each for every weapon */
  daily(day, who) {
    let h = 2166136261 >>> 0;
    for (const ch of day + '|' + String(who || '').toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    const pickOf = list => list[Math.floor(rnd() * list.length)];
    const order = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return {
      fins: order(FIN_WEAPONS).map(w => pickOf(FINS.filter(f => f.w === w && !f.pass))),
      wraps: order(WRAP_WEAPONS).map(w => pickOf(WRAPS.filter(x => x.w === w && x.shop))),
      charms: order(CHARM_WEAPONS).map(w => pickOf(CHARMS.filter(c => c.w === w && !c.pass)))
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
    g.traverse(o => { if (o.userData.ring) rings.push(o); });
    for (const o of rings) o.parent.remove(o);
    g.rotation.y = Math.PI / 2 - 0.4;          // (its front, out of a weapon's side, toward the camera)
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
  /** a charm on its ring (a fresh copy): hung from (0, 0, 0), 1 tall, its front out of a weapon's
      left side (-x) */
  model(look) {
    if (!this.models[look]) this.models[look] = this.build(look);
    return this.models[look].clone(true);
  },
  /** the glass of the ring (one for all): clear, its edges catching the light */
  glass() {
    if (this.glassMat) return this.glassMat;
    const m = this.glassMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f2fbff').convertSRGBToLinear(), roughness: 0.04, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.5, flatShading: true, depthWrite: false,
      emissive: new THREE.Color('#cfe6f5').convertSRGBToLinear(), emissiveIntensity: 0.55 });
    m.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n'
        + 'float glassF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.6);\n'
        + 'gl_FragColor.rgb += vec3(0.7, 0.88, 1.0) * glassF * 0.9;\ngl_FragColor.a = clamp(gl_FragColor.a + glassF * 0.5, 0.0, 1.0);');
    };
    m.customProgramCacheKey = () => 'charmglass';
    return m;
  },
  /** (their ask, 2026-12-10: "attach importance to the detail of the charm": round, smooth toys, not a
      pile of blocks; one glass ring joined to the weapon, as Rivals'.) Each is made facing +z, then
      sized to CHARM_BODY and hung with its top on the ring's bottom; the whole turned to face -x */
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
          mesh(latheS([[0, 0.17], [0.06, 0.165], [0.125, 0.13], [0.168, 0.07], [0.178, 0.03], [0.165, 0.008], [0.12, 0.02], [0, 0.03]], 40, 44), cap),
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
        add(mesh(latheS([[0, 0.17], [0.09, 0.155], [0.17, 0.1], [0.222, 0.02], [0.216, -0.02], [0.17, -0.012], [0.06, -0.002], [0, 0]], 48, 56), cap),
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
          mesh(latheS([[0.05, -0.2], [0.058, -0.23], [0.064, -0.25], [0.04, -0.255]], 12, 32), mat('#5a606c', { metalness: 0.35, roughness: 0.35 })),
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
        const g = goldOf(null, { side: THREE.DoubleSide }), wood = mat('#4a3426', { roughness: 0.55, clearcoat: 0.4 });
        add(mesh(latheS([[0, 0.0], [0.05, 0.0], [0.03, 0.03], [0.026, 0.07], [0.04, 0.11], [0.12, 0.17], [0.172, 0.26], [0.188, 0.36], [0.185, 0.4]], 60, 48), g, 0, -0.2, 0),
          mesh(tor(0.185, 0.012, 10, 48), g, 0, 0.2, 0, Math.PI / 2),
          mesh(tor(0.07, 0.018, 12, 28, Math.PI), g, -0.19, 0.06, 0, 0, 0, Math.PI / 2), mesh(tor(0.07, 0.018, 12, 28, Math.PI), g, 0.19, 0.06, 0, 0, 0, -Math.PI / 2),
          mesh(rbox(0.25, 0.055, 0.19, 0.014, 8), wood, 0, -0.235, 0), mesh(rbox(0.19, 0.05, 0.15, 0.014, 8), wood, 0, -0.185, 0),
          mesh(rbox(0.1, 0.03, 0.01, 0.004, 4), g, 0, -0.235, 0.098),
          mesh(extr(starShape(0.05, 0.022, 5, 0.18), 0.008, 0.006, 3), goldOf('#fff1b8', { emissive: '#6a5a20' }), 0, 0.06, 0.17, -0.1));
        break;
      }
      default: add(mesh(sph(0.2), mat('#f6f6f6')));
    }
    // sized to CHARM_BODY at its biggest, its top on the ring's bottom (the ring goes into it)
    const { R, r } = CHARM_RING;
    t.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(t);
    const sz = bb.getSize(new THREE.Vector3());
    t.scale.multiplyScalar(CHARM_BODY / Math.max(sz.x, sz.y));
    t.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(t);
    // (its back at the weapon's side, the ring going into it there: it hangs in front of the side, not
    // through it)
    t.position.x -= (bb.min.x + bb.max.x) / 2; t.position.z += -0.4 * r - bb.min.z;
    t.position.y += -2 * R - 0.2 * r - bb.max.y;
    // the ring: one, of glass, many-sided (their ask, as Rivals'). Its top at 0: into the weapon
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, r, 6, 8), this.glass());
    ring.position.y = -R; ring.rotation.z = Math.PI / 8;          // (a flat side at the top and the bottom)
    ring.userData.ring = true;
    const F = new THREE.Group(), g = new THREE.Group();
    F.add(ring, t);
    F.rotation.y = -Math.PI / 2;                                  // (made facing +z: turned out of the weapon's side)
    g.add(F);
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
  /** where a weapon's charm hangs (cached): { p: the point, in its body part's own space, where the
      ring goes into it; out: the way out of the weapon there; s: the charm's size there }. On the left
      side (the side you see in first person and in the menus), toward the back and up near the top
      (found on the model itself, so the ring meets it); the Knife's from the end of its handle; the
      Fists' from the right wrist. The same size on every weapon (CHARM_SIZE of the AK's length) */
  pointFor(id) {
    if (this.points[id]) return this.points[id];
    const def = WEAPON_DEFS[id];
    // (the Fists: from the side of the forearm, just behind the fist (measured): first person's arm is 0.3
    // thick, from the fist back along +z, seen from behind: its left side, toward the middle of the
    // screen; the body's arm points down -y, its outside +x, 0.24 out: facing that way, turned round)
    if (!def || !def.model) return (this.points[id] = { fists: true,
      vm: { j: 'VM_R_Hand', p: new THREE.Vector3(-0.15, 0.06, 0.16), out: new THREE.Vector3(-1, 0, 0), yaw: 0 },
      r15: { j: 'RightHand', p: new THREE.Vector3(0.24, 0.12, 0), out: new THREE.Vector3(1, 0, 0), yaw: Math.PI } });
    const parts = Assets.weaponParts(def.model), body = parts && parts.body;
    if (!body) return (this.points[id] = null);
    body.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(body), size = bb.getSize(new THREE.Vector3()), L = Math.max(size.x, size.y, size.z);
    const lerp = (a, b, k) => a + (b - a) * k;
    // (from outside, straight in: where it meets the model. A gun: toward the middle, so first person sees
    // it: from the back, 45% of the way for the long ones)
    let from, dir;
    const bottom = CHARM_FROM_BOTTOM.includes(id);
    if (def.cls === 'knife') { from = new THREE.Vector3(lerp(bb.min.x, bb.max.x, 0.5), lerp(bb.min.y, bb.max.y, 0.35), bb.max.z + L); dir = new THREE.Vector3(0, 0, -1); }
    else if (bottom) { from = new THREE.Vector3(lerp(bb.min.x, bb.max.x, 0.5), bb.min.y - L, lerp(bb.min.z, bb.max.z, 0.5)); dir = new THREE.Vector3(0, 1, 0); }
    else {
      const nade = def.cls === 'grenade';
      // (a pistol's: halfway along, in front of the hand that holds it)
      from = new THREE.Vector3(bb.min.x - L, lerp(bb.min.y, bb.max.y, nade ? 0.72 : def.slot === 0 ? 0.66 : 0.72), nade ? lerp(bb.min.z, bb.max.z, 0.5) : lerp(bb.max.z, bb.min.z, def.slot === 0 ? 0.45 : 0.5));
      dir = new THREE.Vector3(1, 0, 0);
    }
    const ray = new THREE.Raycaster(), hitAt = f => { ray.set(f, dir); ray.far = L * 3; const h = ray.intersectObject(body, true)[0]; return h ? h.point : null; };
    const P = hitAt(from) || from.clone().addScaledVector(dir, L);      // (missed: the side of its box)
    // (anything below it sticking out further than where it hangs, a grenade's round body or a
    // magazine: it hangs out at least far enough to clear that, as a charm on a ball rests on the ball)
    const Lc = this.akLen() * CHARM_SIZE, side = def.cls === 'knife' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    let lean = 0;
    if (!bottom) for (const k of [0.3, 0.55, 0.8, 1]) for (const w of [-0.3, 0, 0.3]) {
      const f = P.clone().addScaledVector(dir, -L); f.y -= k * Lc; f.addScaledVector(side, w * Lc);
      const H = hitAt(f);
      if (!H) continue;
      const stick = P.clone().sub(H).dot(dir) + 0.04 * Lc;               // (how far out past it, and a hair)
      if (stick > 0) lean = Math.max(lean, Math.asin(Math.min(0.94, stick / (k * Lc))));
    }
    const local = body.worldToLocal(P.clone()), out = body.worldToLocal(P.clone().sub(dir)).sub(local).normalize();
    const ws = body.getWorldScale(new THREE.Vector3()).x || 1;
    return (this.points[id] = { p: local, out, lean, s: Lc / ws });
  },
  /** put a charm (a look, or null: none) on an attached weapon (attachWeapon's, or { id, parts, rig });
      vm: the first-person one (its own scene: gravity turns with the camera) */
  /** where a charm goes on an attached weapon: { host: the part or joint it hangs from, p: the point
      there (its ring's top), s: its size there, out: the way out of the weapon, lean: the least it hangs
      out that way, yaw: its turn about its string (0: facing out of a weapon's left side) } (null: nowhere) */
  spot(att) {
    const at = att && this.pointFor(att.id);
    if (!at) return null;
    if (!at.fists) { const host = att.parts && att.parts.body; return host ? { host, p: at.p, s: at.s, out: at.out, lean: at.lean } : null; }
    const rig = att.rig, type = rig && rig.type === 'r15' ? 'r15' : 'vm', fr = rig && at[type], host = fr && rig.joints && rig.joints[fr.j];
    if (!host) return null;
    // (the Fists': the size a gun's would be on that rig: its weapons ride its grip joint, a body's at
    // tpAttach's scale)
    const wj = rig.joints[PART_JOINTS[type].body], v = this._v;
    const k = (type === 'r15' ? Assets.data.tpAttach.scale : 1) * (wj ? wj.getWorldScale(v).x : 1) / (host.getWorldScale(v).x || 1);
    return { host, p: fr.p, s: this.akLen() * CHARM_SIZE * k, out: fr.out, lean: 0, yaw: fr.yaw };
  },
  put(att, look, vm) {
    if (!att) return;
    if (att.charm) { const c = att.charm; if (c.root.parent) c.root.parent.remove(c.root); this.live.delete(c); att.charm = null; }
    if (!look || !CHARM_LOOKS[look]) return;
    const sp = this.spot(att);
    if (!sp) return;
    const root = new THREE.Group(), hang = this.model(look);
    root.position.copy(sp.p);
    hang.scale.setScalar(sp.s);
    root.add(hang);
    sp.host.add(root);
    if (vm) root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    const c = { att, root, hang, look, vm: !!vm, out: sp.out || null, min: Math.sin(Math.max(CHARM_OUT, sp.lean || 0)), yaw: sp.yaw || 0, dir: new THREE.Vector3(0, -1, 0), vel: new THREE.Vector3(), prev: new THREE.Vector3(), pv: new THREE.Vector3(), init: false, t: Math.random() * 10 };
    att.charm = c;
    this.live.add(c);
  },
  /** every frame: each charm swings like a pendulum, pulled down (in first person: down as the camera
      sees it) and thrown about by how its weapon moves; a little twist on its ring. Never into its
      weapon: it hangs at least CHARM_OUT out from the side it's on, more where the weapon sticks
      out below it (pointFor's lean) */
  update(dt) {
    if (!this.live.size || !(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    const v = this._v, a = this._a, q = this._q, q2 = this._q2;
    for (const c of this.live) {
      let top = c.root;
      while (top.parent) top = top.parent;
      if (!top.isScene) { this.live.delete(c); continue; }           // (its weapon was put away)
      c.root.updateMatrixWorld(true);
      c.root.getWorldPosition(v);
      if (!c.init) { c.prev.copy(v); c.pv.set(0, 0, 0); c.init = true; }
      a.copy(v).sub(c.prev).divideScalar(dt);                          // its speed now
      const acc = c.pv.clone().sub(a).divideScalar(-dt).clampLength(0, 70);   // (and how that changed)
      c.pv.copy(a); c.prev.copy(v);
      const g = this._d.set(0, -1, 0);
      if (c.vm) g.applyQuaternion(q.copy(World.camera.quaternion).invert());
      // where it's pulled: down, minus the push of the weapon speeding up (a scale to the hand's size)
      const want = g.multiplyScalar(9.8).addScaledVector(acc, -0.55).normalize();
      c.vel.addScaledVector(want.sub(c.dir), 70 * dt);
      c.vel.multiplyScalar(Math.exp(-5.5 * dt));
      c.dir.addScaledVector(c.vel, dt).normalize();
      c.root.parent.getWorldQuaternion(q2);
      if (c.out) {
        const n = this._n.copy(c.out).applyQuaternion(q2), d = c.dir.dot(n), min = c.min;
        if (d < min) { c.dir.addScaledVector(n, min - d).normalize(); const vn = c.vel.dot(n); if (vn < 0) c.vel.addScaledVector(n, -vn); }
      }
      // hang that way, as its weapon sees it (so it keeps facing out of the weapon's side as that turns)
      c.hang.quaternion.setFromUnitVectors(this._d.set(0, -1, 0), this._a.copy(c.dir).applyQuaternion(q2.invert()));
      c.t += dt;
      c.hang.rotateY(c.yaw + Math.sin(c.t * 1.4) * 0.25 + c.vel.x * 0.12);
    }
  }
};
