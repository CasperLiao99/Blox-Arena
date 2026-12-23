/* =====================================================================
   wraps.js — weapon wraps (their ask, 2026-12-08, after Rivals' own:
   "two colours, reversible: Inverted; the neon part is part of the wrap").
   A wrap is a look: a pattern for a weapon's body, a second colour for its
   other parts, and maybe a glow (neon) on one of the two. Inverted swaps
   which parts get which. Every look can be had for every weapon, the Fists
   too (their ask: on them it's gloves; 2026-12-10: the arms as well): you own it for that weapon
   (Rivals' way; the Pass's looks aren't sold). Which parts are the body is worked out from
   each weapon's own colours (Wraps.splitOf). Here: the looks, the shader,
   the patterns and the rolled-sheet picture. Owning and putting them on:
   progress.js; the screens: menus.js, armory.js.
   ===================================================================== */
'use strict';

const WRAP_PRICES = [10, 20, 35, 60, 100];    // cubes, by rarity (Common, Rare, Epic, Legendary, Mythic)
const WRAP_SCALE = 3.2;                       // pattern tiles per unit of the weapon's model
/* pat = the body's pattern (Wraps.draw), c = its colours; b = the other parts' colour (the rolled
   sheet's back in its picture); neon: 'b' (the other parts glow) or 'a' (the body does); shine =
   glossier; anim: 'hue' (the colours run round the rainbow) or 'pulse' (the glow breathes) */
const WRAP_LOOKS = {
  mustard: { name: 'Mustard', r: 0, pat: 'solid', c: ['#d9a43a'], b: '#232323', clear: 1 },
  sand: { name: 'Sand', r: 0, pat: 'solid', c: ['#dcc89c'], b: '#1c1c1c', clear: 1 },
  salmon: { name: 'Salmon', r: 0, pat: 'solid', c: ['#f29a86'], b: '#7a3d33', clear: 1 },
  magenta: { name: 'Magenta', r: 0, pat: 'solid', c: ['#e03ce8'], b: '#1f3470', clear: 1 },
  olive: { name: 'Olive', r: 0, pat: 'solid', c: ['#7d8a3c'], b: '#2c3018', clear: 1 },
  sky: { name: 'Sky', r: 0, pat: 'solid', c: ['#7cc8ff'], b: '#f4f8ff', clear: 1 },
  bubblegum: { name: 'Bubblegum', r: 0, pat: 'solid', c: ['#ff8fcf'], b: '#fff1f8', clear: 1 },
  woodland: { name: 'Woodland', r: 0, pat: 'camo', c: ['#556236', '#2f3a1e', '#7d6c45', '#1c1f14'], b: '#1c1f14' },
  desert: { name: 'Desert', r: 0, pat: 'camo', c: ['#dcc591', '#b39563', '#8a6d45', '#efe2c0'], b: '#5e4a2f' },
  arctic: { name: 'Arctic', r: 0, pat: 'camo', c: ['#eef3f7', '#b9c6d3', '#8394a6', '#ffffff'], b: '#5d6b7a' },
  checker: { name: 'Checkers', r: 0, pat: 'checker', c: ['#f2f2f2', '#1d1d1f'], b: '#d8262f' },
  ivory: { name: 'Ivory', r: 0, pat: 'marble', c: ['#efe6d2', '#a8977a'], b: '#3a3226' },
  granite: { name: 'Granite', r: 1, pat: 'granite', c: ['#58585e', '#26262a', '#a4a4ac'], b: '#1a1a1e' },
  glitch: { name: 'Glitch', r: 1, pat: 'glitch', c: ['#2a1a6e', '#3fb6ff', '#7d4dff'], b: '#120a3a' },
  brick: { name: 'Clay Tiles', r: 1, pat: 'tiles', c: ['#a8291f', '#5a120c'], b: '#e8a27a' },
  spots: { name: 'Ink Spots', r: 1, pat: 'spots', c: ['#f6f6f6', '#141414'], b: '#141414' },
  scales: { name: 'Dragon Scale', r: 1, pat: 'scales', c: ['#ff9440', '#a8461a'], b: '#1d1d1d' },
  foil: { name: 'Foil', r: 1, pat: 'foil', c: ['#d4d9df', '#8e959d'], b: '#5b6168', shine: 0.8 },
  tiger: { name: 'Tiger', r: 1, pat: 'stripes', c: ['#ff9a2e', '#1a1208'], b: '#1a1208' },
  carbon: { name: 'Carbon', r: 1, pat: 'carbon', c: ['#34383e', '#121416'], b: '#c0262f', shine: 0.45 },
  crystal: { name: 'Crystal Cave', r: 2, pat: 'crystal', c: ['#0a2470', '#2f8bff', '#a8e0ff'], b: '#a8e0ff', neon: 'b' },
  baroque: { name: 'Gold Baroque', r: 2, pat: 'swirl', c: ['#2a2016', '#d9aa4c'], b: '#e6e6e6', shine: 0.5 },
  lowpoly: { name: 'Low Poly', r: 2, pat: 'poly', c: ['#9be52b', '#5fa818', '#cfff5a', '#2e6b10'], b: '#1d2a12' },
  crackle: { name: 'Crackle', r: 2, pat: 'crackle', c: ['#8e1b1b', '#2a0505'], b: '#2a0505' },
  citrus: { name: 'Citrus', r: 2, pat: 'gradient', c: ['#8fe03a', '#ff8a1f'], b: '#ffd43a' },
  starlight: { name: 'Starlight', r: 2, pat: 'stars', c: ['#36cfff', '#a6f2ff'], b: '#a6f2ff', neon: 'b' },
  plastic: { name: 'Plastic', r: 2, pat: 'solid', c: ['#e8202e'], b: '#ffffff', shine: 0.95 },
  hex: { name: 'Hexcore', r: 2, pat: 'hex', c: ['#0e1820', '#2df0ff'], b: '#2df0ff', neon: 'b' },
  volt: { name: 'Volt', r: 2, pat: 'solid', c: ['#1b1d22'], b: '#c6ff3d', neon: 'b' },
  magma: { name: 'Magma', r: 3, pat: 'lava', c: ['#1e0a04', '#ff5a1f'], b: '#ff5a1f', neon: 'b', anim: 'pulse' },
  galaxy: { name: 'Galaxy', r: 3, pat: 'galaxy', c: ['#120a3a', '#6d5cff', '#ff6bd6'], b: '#ff6bd6', neon: 'b', anim: 'hue' },
  prism: { name: 'Prism', r: 3, pat: 'gradient', c: ['#ff4fd8', '#4fe6ff'], b: '#ffffff', neon: 'b', anim: 'hue', shine: 0.4 },
  circuit: { name: 'Circuit', r: 3, pat: 'circuit', c: ['#06141c', '#2dd4ff'], b: '#2dd4ff', neon: 'b', anim: 'pulse' },
  cubic: { name: 'Cubic', r: 3, pat: 'cubes', c: ['#0a3a48', '#4fe6ff'], b: '#4fe6ff', neon: 'b', anim: 'pulse' },
  // (con: a weapon contract's reward only, progress.js CON_TRACKS)
  gilded: { name: 'Gilded', r: 2, pat: 'foil', c: ['#f7d774', '#b8862b'], b: '#2e2210', shine: 0.9, con: true },
  aurora: { name: 'Aurora', r: 3, pat: 'gradient', c: ['#3dffb0', '#7a5cff'], b: '#0e1426', neon: 'a', anim: 'hue', con: true },
  frostcut: { name: 'Frostcut', r: 3, pat: 'crystal', c: ['#cfefff', '#7fd0ff', '#ffffff'], b: '#bfefff', neon: 'b', shine: 0.8, con: true },
  void: { name: 'Void', r: 4, pat: 'galaxy', c: ['#050008', '#3a0a6e', '#b45cff'], b: '#b45cff', neon: 'b', anim: 'pulse', con: true }
};
const WRAP_PASS = ['galaxy', 'circuit', 'starlight'];          // the Pass's own: not sold
/* which parts of a weapon take the pattern, which the second colour, and which keep their own colours
   (their ask, 2026-12-09: these six were "uneven". Rivals' way, from their inspect video: the pattern
   on the body, the second colour on the barrel, the magazine and the small parts). Nothing is left
   out (their ask, the same day: the Sniper's screws and trigger "should also have wrap", like its
   scope; in their Rivals shots even the shells are wrapped, the pattern on the shell and the second
   colour on its brass): only the Sniper's lens keeps its own colour. A part ('mag') or one of the
   model's own colours ([r, g, b], its vertex colour); everything else is the body. tex: the light
   half of its picture is the body (the Knife: its blade). A weapon not here: each pixel by its own
   brightness (Wraps.splitOf). Their asks, 2026-12-10: the Shotgun's pump in the second colour, not
   the body's; the Revolver's handle the same as its cylinder; the Handgun as in their picture: the
   pattern on the slide and the magazine's base, the second colour on the frame and the grip */
const WRAP_FIT = {
  shotgun: { other: ['pump', [0.026, 0.030, 0.037], [0.584, 0.361, 0.068]] },           // pump; barrel, tube, trigger guard; the shells' brass
  sniper: { other: ['mag', [0.026, 0.030, 0.037], [0.011, 0.012, 0.014], [0.063, 0.072, 0.089]],   // barrel, scope, bolt, butt pad; screws, trigger
            keep: [[0.008, 0.016, 0.025]] },                                            // the lens
  g17: { other: [[0.040, 0.040, 0.040], [0.035, 0.035, 0.035], [1, 1, 1], [0, 0, 0]] },  // frame and grip; trigger, levers, sights; their dots
  revolver: { other: ['mag', [0.102, 0.042, 0.019]] },                                  // the cylinder; the handle
  grenade: { other: ['spoon', 'pin', [0.084, 0.073, 0.058]] },                          // lever, pin, fuse
  knife: { tex: 1 }
};
const WRAP_WEAPONS = Object.keys(WEAPON_DEFS);
const WRAPS = [];
for (const wid of WRAP_WEAPONS) for (const look in WRAP_LOOKS)
  WRAPS.push(Object.assign({}, WRAP_LOOKS[look], { id: wid + '_' + look, look, w: wid, price: WRAP_PRICES[WRAP_LOOKS[look].r], shop: !WRAP_PASS.includes(look) && !WRAP_LOOKS[look].con }));
const WRAP_BY_ID = Object.fromEntries(WRAPS.map(w => [w.id, w]));

// the shader: on a weapon, the pattern as Wraps.layout laid it on each face (WRAP_UV); on the hands,
// the pattern seen from the model's three axes (blended by the surface's facing). The body gets the
// pattern, the other parts the second colour, the neon side its glow. Colours: the canvas is sRGB
const WRAP_GLSL_HEAD = `uniform sampler2D uWrapMap;
uniform float uWrapAmt;
uniform float uWrapScale;
uniform float uWrapHue;
uniform float uWrapCut;
uniform float uWrapFlip;
uniform float uWrapInv;
uniform float uWrapClear;
uniform float uWrapGlowA;
uniform float uWrapGlowB;
uniform vec3 uWrapB;
varying vec3 vWrapP;
varying vec3 vWrapN;
vec3 wrapHue(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
`;
const WRAP_GLSL = `
#ifdef WRAP_UV
  vec3 wrapT = texture2D(uWrapMap, vWrapUv * uWrapScale).rgb;
#else
  vec3 wrapN = pow(abs(normalize(vWrapN)), vec3(4.0));
  wrapN /= max(1e-4, wrapN.x + wrapN.y + wrapN.z);
  vec3 wrapP = vWrapP * uWrapScale;
  vec3 wrapT = texture2D(uWrapMap, wrapP.zy).rgb * wrapN.x + texture2D(uWrapMap, wrapP.xz).rgb * wrapN.y + texture2D(uWrapMap, wrapP.xy).rgb * wrapN.z;
#endif
  wrapT = pow(wrapT, vec3(2.2));
  vec3 wrapBc = uWrapB;
  if (uWrapHue != 0.0) { wrapT = max(wrapHue(wrapT, uWrapHue), 0.0); wrapBc = max(wrapHue(wrapBc, uWrapHue), 0.0); }
  // which part this is: the weapon's own light or dark colour (Wraps.splitOf), the bigger of the two
  // being the body; uWrapFlip turns it round (that, and Inverted)
  float wrapL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float wrapW = max(uWrapCut * 0.12, 0.0003);
  float wrapA = abs(smoothstep(uWrapCut - wrapW, uWrapCut + wrapW, wrapL) - uWrapFlip);
  float wrapM = uWrapAmt;
#ifdef WRAP_UV
  // (laid out: each face's part was decided when the weapon loaded, WRAP_FIT: 0 the body, 1 the
  // other parts, 2 its own colours, 3 by its brightness as above)
  if (vWrapPart < 2.5) wrapA = abs(step(vWrapPart, 0.5) - uWrapInv);
  wrapM *= 1.0 - step(1.5, vWrapPart) * step(vWrapPart, 2.5);
#endif
#ifdef WRAP_HANDS
  // (the Fists' on a body: the arms wear the other side of it from the fists, their ask 2026-12-10;
  // a see-through one leaves the arms their own colours)
  wrapA = mix(wrapA, 1.0 - wrapA, vWrapArm);
  wrapM *= 1.0 - uWrapArmClear * vWrapArm * (1.0 - wrapA);
#endif
  // (a see-through one, the one-colour commons: the second colour's parts keep their own colours)
  wrapM *= 1.0 - uWrapClear * (1.0 - wrapA);
  vec3 wrapC = mix(wrapBc, wrapT, wrapA);
#ifdef WRAP_HANDS
  wrapM *= vWrapHand;      // (a body: only its arms and hands wear the Fists' wrap)
#endif
  // (the neon side: lit less, glowing more, so it keeps its colour instead of going white)
  float wrapG = wrapA * uWrapGlowA + (1.0 - wrapA) * uWrapGlowB;
  diffuseColor.rgb = mix(diffuseColor.rgb, wrapC * (1.0 - 0.5 * min(wrapG, 1.0)), wrapM);
  totalEmissiveRadiance += wrapC * (wrapG * wrapM);
`;
const WRAP_GLOW = 0.6;
const WRAP_ONE = { cut: -1, flip: 0 };        // a one-colour thing (the fists): all of it is the body
const WRAP_ARM = { cut: 9, flip: 0 };         // (the Fists' arms: all of it the other parts, the second colour)

const Wraps = {
  canvases: {}, textures: {}, rolls: {}, looks: {}, splits: {}, px: {}, mats: new Map(), live: [], laid: {},

  /** a weapon's wraps (shop: only the ones sold) */
  forWeapon(weaponId, shop) { return WRAPS.filter(w => w.w === weaponId && (!shop || w.shop)); },
  /** what's worn, as the game says it (and sends it): a look ('glitch'), the look inverted
      ('glitch_i'), or a wrap you own ('ak_glitch'). -> { w: the look, inv } */
  parse(spec) {
    if (!spec || typeof spec !== 'string') return null;
    if (WRAP_LOOKS[spec]) return { w: this.look(spec), inv: false };
    if (spec.endsWith('_i') && WRAP_LOOKS[spec.slice(0, -2)]) return { w: this.look(spec.slice(0, -2)), inv: true };
    return WRAP_BY_ID[spec] ? { w: WRAP_BY_ID[spec], inv: false } : null;
  },
  look(k) { return this.looks[k] || (this.looks[k] = Object.assign({ look: k, id: k }, WRAP_LOOKS[k])); },
  spec(look, inv) { return look ? look + (inv ? '_i' : '') : null; },

  // ------------------------------------------------------------ on a weapon
  /** a weapon's material in a wrap (one per material, weapon, look and way round) */
  material(base, wid, w, inv, sp) {
    sp = sp || this.splits[wid] || { cut: -1, flip: 0 };
    const key = base.uuid + ':' + wid + ':' + w.look + (inv ? ':i' : '');
    let m = this.mats.get(key);
    if (m) { const u = m.userData.wrapU; u.uWrapCut.value = sp.cut; u.uWrapFlip.value = sp.flip ^ (inv ? 1 : 0); return m; }
    m = base.clone();
    m.roughness = clamp((base.roughness !== undefined ? base.roughness : 0.55) - (w.shine || 0) * 0.5, 0.06, 1);
    m.metalness = Math.min(1, (base.metalness || 0) + (w.shine || 0) * 0.3);
    const u = this.uniforms(w, sp, inv), laid = !!this.laid[wid];
    u.uWrapScale.value = this.scaleOf(wid);
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = (laid ? 'attribute vec2 wrapUv;\nattribute float wrapPart;\nvarying vec2 vWrapUv;\nvarying float vWrapPart;\n' : '') +
        'varying vec3 vWrapP;\nvarying vec3 vWrapN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n\tvWrapP = position;\n\tvWrapN = normal;' + (laid ? '\n\tvWrapUv = wrapUv;\n\tvWrapPart = wrapPart;' : ''));
      sh.fragmentShader = (laid ? '#define WRAP_UV\nvarying vec2 vWrapUv;\nvarying float vWrapPart;\n' : '') +
        WRAP_GLSL_HEAD + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + WRAP_GLSL);
    };
    m.customProgramCacheKey = () => laid ? 'wrap4uv' : 'wrap4';
    m.userData.wrapU = u;
    m.needsUpdate = true;
    if (w.anim) this.live.push({ u, w });
    this.mats.set(key, m);
    return m;
  },
  uniforms(w, sp, inv) {
    return { uWrapMap: { value: this.texture(w) }, uWrapAmt: { value: 1 }, uWrapScale: { value: WRAP_SCALE }, uWrapHue: { value: 0 },
      uWrapB: { value: new THREE.Color(w.b || wrapShade(w.c[0], 0.6)).convertSRGBToLinear() },
      uWrapCut: { value: sp.cut }, uWrapFlip: { value: sp.flip ^ (inv ? 1 : 0) }, uWrapInv: { value: inv ? 1 : 0 }, uWrapClear: { value: w.clear && sp !== WRAP_ONE ? 1 : 0 },
      uWrapGlowA: { value: w.neon === 'a' ? WRAP_GLOW : 0 }, uWrapGlowB: { value: w.neon === 'b' ? WRAP_GLOW : 0 } };
  },
  /** dress an attached weapon (attachWeapon's result, or { id, objects, rig }) in a wrap (a spec,
      see parse), or back in its own colours */
  apply(att, spec) {
    if (!att || !att.objects) return;
    if (att.id === 'fists') { this.hands(att.rig, spec); return; }
    const p = att.id ? this.parse(spec) : null, sp = p ? this.splitOf(att.id, att.objects) : null;
    for (const root of att.objects) root.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.charm) return;      // (a charm on it keeps its own colours)
      if (!o.userData.baseMat || !o.material.userData.wrapU) o.userData.baseMat = o.material;    // (recoloured since: that's its own now)
      o.material = p ? this.material(o.userData.baseMat, att.id, p.w, p.inv, sp) : o.userData.baseMat;
    });
  },
  /** the Fists' wrap: the fists and the arms (their ask, 2026-12-10: "fists has wrap and also arms
      can have wrap"), each its own side of it (their ask, 2026-12-10: "the arm's wrap should be
      different from the fist's"): the fists the pattern, the arms the second colour; Inverted, the
      other way round (a see-through one-colour wrap: on the fists only). First person and the
      pictures: the hand and arm meshes; a body: the arms and hands of its one skinned mesh */
  hands(rig, spec) {
    if (!rig) return;
    const p = this.parse(spec);
    if (rig.skin) { rig.wrap = p ? this.handsMaterial(rig, p.w, p.inv) : null; Assets.skinOf(rig); return; }
    for (const role of ['Skin', 'Shirt']) for (const o of (rig.roles && rig.roles[role]) || []) {      // (first person: the hands are Skin, the arms Shirt)
      if (!o.userData.baseMat || !o.material.userData.wrapU) o.userData.baseMat = o.material;
      o.material = p ? this.material(o.userData.baseMat, 'fists', p.w, p.inv, role === 'Skin' ? WRAP_ONE : WRAP_ARM) : o.userData.baseMat;
    }
  },
  /** a body's material with the Fists' wrap on its arms and hands (the vertices on those joints) */
  handsMaterial(rig, w, inv) {
    const key = 'arms:' + w.look + (inv ? ':i' : '');
    let m = this.mats.get(key);
    if (m) return m;
    const ix = rig.jointIndex || {}, u = this.uniforms(w, WRAP_ONE, inv);
    u.uArmJ = { value: ['LeftHand', 'RightHand', 'LeftLowerArm', 'RightLowerArm', 'LeftUpperArm', 'RightUpperArm'].map(n => ix[n] !== undefined ? ix[n] : -9) };
    u.uWrapArmClear = { value: w.clear ? 1 : 0 };
    m = Assets.skinMat.clone();
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'uniform float uArmJ[6];\nvarying float vWrapHand;\nvarying float vWrapArm;\nvarying vec3 vWrapP;\nvarying vec3 vWrapN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n\tvWrapP = position;\n\tvWrapN = normal;\n\tvWrapHand = 0.0;\n\tvWrapArm = 0.0;\n\tfor (int i = 0; i < 6; i++) if (abs(skinIndex.x - uArmJ[i]) < 0.5) { vWrapHand = 1.0; vWrapArm = i < 2 ? 0.0 : 1.0; }');
      sh.fragmentShader = '#define WRAP_HANDS\nvarying float vWrapHand;\nvarying float vWrapArm;\nuniform float uWrapArmClear;\n' + WRAP_GLSL_HEAD + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + WRAP_GLSL);
    };
    m.customProgramCacheKey = () => 'wrap4a2';
    m.userData.wrapU = u;
    m.needsUpdate = true;
    if (w.anim) this.live.push({ u, w });
    this.mats.set(key, m);
    return m;
  },
  /** the moving ones: the rainbow runs, the glow breathes */
  update() {
    if (!this.live.length) return;
    const t = performance.now() / 1000, k = 0.45 + 0.9 * (0.5 + 0.5 * Math.sin(t * 3.2));
    for (const l of this.live) {
      if (l.w.anim === 'hue') l.u.uWrapHue.value = (t * 0.7) % (Math.PI * 2) || 0.0001;
      else { l.u.uWrapGlowA.value = l.w.neon === 'a' ? WRAP_GLOW * k : 0; l.u.uWrapGlowB.value = l.w.neon === 'b' ? WRAP_GLOW * k : 0; }
    }
  },
  /** lays the wrap out on a weapon (their ask, 2026-12-09: the wraps were "uneven"; now Rivals' way).
      Each flat face gets the pattern straight on: no blending, no stretching; upright on the sides,
      along the barrel on the top and bottom; across a fold it carries on from the face next to it,
      so it doesn't jump. The same size all over the weapon (scaleOf). Which faces take the
      pattern, the second colour or keep their own: WRAP_FIT. Leaves on each part's geometry:
      wrapUv (where on the pattern, in the model's units) and wrapPart (0 the body, 1 the other
      parts, 2 its own colours, 3 by its brightness, per pixel). parts: { key: mesh }, each at rest
      in the weapon's frame (Assets.mergeWeapons: +y up, -z along the barrel) */
  layout(wid, parts) {
    const list = [];
    let T = 0;
    for (const k in parts) {
      const G = parts[k] && parts[k].geometry;
      if (!G || !G.attributes.position || G.index) continue;
      list.push({ mesh: parts[k], k, t0: T, n: G.attributes.position.count / 3 | 0 });
      T += G.attributes.position.count / 3 | 0;
    }
    if (!T) return;
    // every triangle in the weapon's frame; its normal from its corners, turned to agree with the model's
    const P = new Float64Array(T * 9), Nn = new Float64Array(T * 3), Ar = new Float64Array(T);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const L of list) {
      L.mesh.updateMatrix();
      const G = L.mesh.geometry, PA = G.attributes.position, NA = G.attributes.normal, M = L.mesh.matrix;
      const NM = new THREE.Matrix3().getNormalMatrix(M);
      for (let t = 0; t < L.n; t++) {
        const o = (L.t0 + t) * 9;
        for (let j = 0; j < 3; j++) {
          v.fromBufferAttribute(PA, t * 3 + j).applyMatrix4(M);
          P[o + j * 3] = v.x; P[o + j * 3 + 1] = v.y; P[o + j * 3 + 2] = v.z;
          for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[o + j * 3 + a]); hi[a] = Math.max(hi[a], P[o + j * 3 + a]); }
        }
        const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2];
        const bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz);
        Ar[L.t0 + t] = len / 2;
        if (len > 0) { nx /= len; ny /= len; nz /= len; }
        if (NA) {
          s.set(0, 0, 0);
          for (let j = 0; j < 3; j++) s.add(v.fromBufferAttribute(NA, t * 3 + j));
          s.applyMatrix3(NM);
          if (s.x * nx + s.y * ny + s.z * nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        }
        const q = (L.t0 + t) * 3;
        Nn[q] = nx; Nn[q + 1] = ny; Nn[q + 2] = nz;
      }
    }
    const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2;
    // corners welded (the parts were built unwelded), edges -> their triangles
    const vid = new Map(), V = new Int32Array(T * 3), VP = [];
    for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) {
      const o = t * 9 + j * 3, key = Math.round(P[o] * 1e4) + ',' + Math.round(P[o + 1] * 1e4) + ',' + Math.round(P[o + 2] * 1e4);
      let id = vid.get(key);
      if (id === undefined) { id = vid.size; vid.set(key, id); VP.push(P[o], P[o + 1], P[o + 2]); }
      V[t * 3 + j] = id;
    }
    const edges = new Map();
    for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) {
      const a = V[t * 3 + j], b = V[t * 3 + (j + 1) % 3];
      if (a === b) continue;
      const key = a < b ? a * 4194304 + b : b * 4194304 + a, e = edges.get(key);
      if (e) e.push(t); else edges.set(key, [t]);
    }
    // flat faces: neighbouring triangles facing the same way (within ~2 degrees)
    const par = new Int32Array(T);
    for (let t = 0; t < T; t++) par[t] = t;
    const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const dotN = (a, b) => Nn[a * 3] * Nn[b * 3] + Nn[a * 3 + 1] * Nn[b * 3 + 1] + Nn[a * 3 + 2] * Nn[b * 3 + 2];
    for (const ts of edges.values()) for (let x = 0; x < ts.length; x++) for (let y = x + 1; y < ts.length; y++)
      if (dotN(ts[x], ts[y]) > 0.9994) { const ra = find(ts[x]), rb = find(ts[y]); if (ra !== rb) par[ra] = rb; }
    const isl = [], of = new Int32Array(T), byRoot = new Map();
    for (let t = 0; t < T; t++) {
      const r = find(t);
      let i = byRoot.get(r);
      if (i === undefined) { i = isl.length; byRoot.set(r, i); isl.push({ n: new THREE.Vector3(), area: 0, u: new THREE.Vector3(), v: new THREE.Vector3(), ou: 0, ov: 0, placed: false, adj: [] }); }
      of[t] = i;
      const I = isl[i];
      I.n.x += Nn[t * 3] * Ar[t]; I.n.y += Nn[t * 3 + 1] * Ar[t]; I.n.z += Nn[t * 3 + 2] * Ar[t]; I.area += Ar[t];
    }
    // each face's way of seeing the pattern: the sides upright (v up, u along the face so it reads
    // the right way round from outside), the top and bottom along the barrel
    for (const I of isl) {
      if (I.n.lengthSq() < 1e-24) I.n.set(0, 1, 0);
      const n = I.n.normalize();
      if (Math.abs(n.y) < 0.8) { I.v.set(0, 1, 0).addScaledVector(n, -n.y).normalize(); I.u.crossVectors(I.v, n); }
      else { I.u.set(0, 0, -1).addScaledVector(n, n.z).normalize(); I.v.crossVectors(n, I.u); }
      I.side = Math.abs(n.x) > 0.966;                // (the weapon's two sides: seen straight on, all lined up)
    }
    // the faces' neighbours: the longest edge between each two
    const best = new Map();
    for (const [key, ts] of edges) {
      const a = Math.floor(key / 4194304), b = key % 4194304;
      const len = Math.hypot(VP[a * 3] - VP[b * 3], VP[a * 3 + 1] - VP[b * 3 + 1], VP[a * 3 + 2] - VP[b * 3 + 2]);
      for (let x = 0; x < ts.length; x++) for (let y = x + 1; y < ts.length; y++) {
        const ia = of[ts[x]], ib = of[ts[y]];
        if (ia === ib) continue;
        const pk = ia < ib ? ia * 4194304 + ib : ib * 4194304 + ia, cur = best.get(pk);
        if (!cur || len > cur.len) best.set(pk, { len, ia, ib, m: [(VP[a * 3] + VP[b * 3]) / 2 - cx, (VP[a * 3 + 1] + VP[b * 3 + 1]) / 2 - cy, (VP[a * 3 + 2] + VP[b * 3 + 2]) / 2 - cz] });
      }
    }
    for (const e of best.values()) { isl[e.ia].adj.push({ to: e.ib, len: e.len, m: e.m }); isl[e.ib].adj.push({ to: e.ia, len: e.len, m: e.m }); }
    // the sides are seen straight on, all lined up; every other face carries on from the face it
    // shares its longest edge with (a face with no side to start from: its biggest face)
    const heap = [];
    const push = x => { heap.push(x); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].len >= heap[i].len) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l].len > heap[m].len) m = l;
          if (r < heap.length && heap[r].len > heap[m].len) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top;
    };
    const place = (i, ou, ov) => {
      const I = isl[i];
      I.placed = true; I.ou = ou; I.ov = ov;
      for (const e of I.adj) if (!isl[e.to].placed) push({ len: e.len, from: i, to: e.to, m: e.m });
    };
    const grow = () => {
      while (heap.length) {
        const e = pop(), B = isl[e.to];
        if (B.placed) continue;
        const A = isl[e.from], m = e.m;
        const ua = m[0] * A.u.x + m[1] * A.u.y + m[2] * A.u.z + A.ou, va = m[0] * A.v.x + m[1] * A.v.y + m[2] * A.v.z + A.ov;
        place(e.to, ua - (m[0] * B.u.x + m[1] * B.u.y + m[2] * B.u.z), va - (m[0] * B.v.x + m[1] * B.v.y + m[2] * B.v.z));
      }
    };
    isl.forEach((I, i) => { if (I.side) place(i, 0, 0); });
    grow();
    const rest = isl.map((I, i) => i).filter(i => !isl[i].placed).sort((a, b) => isl[b].area - isl[a].area);
    for (const i of rest) if (!isl[i].placed) { place(i, 0, 0); grow(); }
    // which part each face is
    const fit = WRAP_FIT[wid] || null;
    let sp = null;
    if (fit && fit.tex) sp = this.splitOf(wid, list.map(L => L.mesh));
    const near = (c, m) => Math.abs(c[0] - m[0]) < 0.003 && Math.abs(c[1] - m[1]) < 0.003 && Math.abs(c[2] - m[2]) < 0.003;
    for (const L of list) {
      const G = L.mesh.geometry, C = G.attributes.color, UV = G.attributes.uv, mat = L.mesh.material;
      const px = fit && fit.tex && mat && mat.map ? this.pixels(mat.map) : null, mc = (mat && mat.color) || { r: 1, g: 1, b: 1 };
      const uvs = new Float32Array(L.n * 6), part = new Float32Array(L.n * 3);
      for (let t = 0; t < L.n; t++) {
        const g = L.t0 + t, I = isl[of[g]];
        for (let j = 0; j < 3; j++) {
          const o = g * 9 + j * 3, dx = P[o] - cx, dy = P[o + 1] - cy, dz = P[o + 2] - cz;
          uvs[t * 6 + j * 2] = dx * I.u.x + dy * I.u.y + dz * I.u.z + I.ou;
          uvs[t * 6 + j * 2 + 1] = dx * I.v.x + dy * I.v.y + dz * I.v.z + I.ov;
        }
        let k = 3;
        if (fit) {
          const col = C ? [C.getX(t * 3), C.getY(t * 3), C.getZ(t * 3)] : [1, 1, 1];
          const hit = ms => !!ms && ms.some(m => typeof m === 'string' ? m === L.k : near(col, m));
          if (fit.tex) {
            let r = mc.r * col[0], gg = mc.g * col[1], b = mc.b * col[2];
            if (px && UV) {
              const tx = px((UV.getX(t * 3) + UV.getX(t * 3 + 1) + UV.getX(t * 3 + 2)) / 3, (UV.getY(t * 3) + UV.getY(t * 3 + 1) + UV.getY(t * 3 + 2)) / 3);
              r *= tx[0]; gg *= tx[1]; b *= tx[2];
            }
            k = 0.2126 * r + 0.7152 * gg + 0.0722 * b > sp.cut ? 0 : 1;
          } else k = hit(fit.keep) ? 2 : hit(fit.other) ? 1 : 0;
        }
        part[t * 3] = part[t * 3 + 1] = part[t * 3 + 2] = k;
      }
      G.setAttribute('wrapUv', new THREE.Float32BufferAttribute(uvs, 2));
      G.setAttribute('wrapPart', new THREE.Float32BufferAttribute(part, 1));
    }
    this.laid[wid] = { len: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) };
  },
  /** the pattern's size on a weapon: about as many repeats along every weapon (the Weapons menu
      shows each one as big as the AK), but not all the way: a small one's pattern would get too fine
      in the hand. -> repeats per unit of the model */
  scaleOf(wid) {
    const L = this.laid[wid] && this.laid[wid].len, R = this.laid.ak && this.laid.ak.len;
    return L && R ? WRAP_SCALE * Math.pow(R / L, 0.85) : WRAP_SCALE;
  },
  /** which of a weapon's parts are its body: its own colours (vertex colours, and its picture's
      where it has one) split into light and dark where they part best (Otsu, by surface area); the
      bigger of the two is the body. One colour only: all of it is. -> { cut (brightness), flip } */
  splitOf(wid, roots) {
    if (this.splits[wid]) return this.splits[wid];
    const N = 128, hist = new Float64Array(N), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let total = 0, pending = false;
    for (const root of roots) root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.userData.charm) return;     // (a charm hanging on it isn't the weapon: its colours moved the Uzi's split)
      const m = o.userData.baseMat || o.material, G = o.geometry, P = G.attributes.position, C = G.attributes.color, UV = G.attributes.uv, I = G.index;
      if (!P) return;
      const px = m && m.map ? this.pixels(m.map) : null, mc = (m && m.color) || { r: 1, g: 1, b: 1 }, n = I ? I.count : P.count;
      if (m && m.map && !px) pending = true;
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = I ? I.getX(t) : t, i1 = I ? I.getX(t + 1) : t + 1, i2 = I ? I.getX(t + 2) : t + 2;
        a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1).sub(a); c.fromBufferAttribute(P, i2).sub(a);
        const area = b.cross(c).length() / 2;
        let r = mc.r, g = mc.g, bl = mc.b;
        if (C) { r *= (C.getX(i0) + C.getX(i1) + C.getX(i2)) / 3; g *= (C.getY(i0) + C.getY(i1) + C.getY(i2)) / 3; bl *= (C.getZ(i0) + C.getZ(i1) + C.getZ(i2)) / 3; }
        if (px && UV) { const tx = px((UV.getX(i0) + UV.getX(i1) + UV.getX(i2)) / 3, (UV.getY(i0) + UV.getY(i1) + UV.getY(i2)) / 3); r *= tx[0]; g *= tx[1]; bl *= tx[2]; }
        const L = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        hist[Math.min(N - 1, Math.floor(Math.sqrt(Math.max(0, L)) * N))] += area; total += area;
      }
    });
    let best = 0, bestT = -1, all = 0, wB = 0, sB = 0;
    const vs = new Float64Array(N);
    for (let i = 0; i < N; i++) all += i * hist[i];
    for (let t = 0; t < N - 1; t++) {
      wB += hist[t]; sB += t * hist[t];
      const wF = total - wB;
      if (!wB || wF <= 1e-9) continue;
      const d = sB / wB - (all - sB) / wF, v = vs[t] = wB * wF * d * d;
      if (v > best) { best = v; bestT = t; }
    }
    // (every cut in the gap between two colours parts them the same: take the middle of the gap)
    let lo = bestT, hi = bestT;
    while (lo > 0 && vs[lo - 1] >= best * (1 - 1e-9)) lo--;
    while (hi < N - 2 && vs[hi + 1] >= best * (1 - 1e-9)) hi++;
    let cut = -1, flip = 0;
    if (bestT >= 0 && best / (total * total) > 1) {
      const e = ((lo + hi) / 2 + 1) / N;
      cut = e * e;
      let light = 0;
      for (let i = bestT + 1; i < N; i++) light += hist[i];
      flip = light < total / 2 ? 1 : 0;
    }
    // (a picture not loaded yet: this is a guess, ask again next time)
    return pending ? { cut, flip } : (this.splits[wid] = { cut, flip });
  },
  /** a texture's pixels (linear), to look up by uv */
  pixels(map) {
    if (this.px[map.uuid] !== undefined) return this.px[map.uuid];
    if (!map.image || !map.image.width) return null;
    let f = null;
    try {
      const img = map.image, W = Math.min(256, img.width), H = Math.min(256, img.height), cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, lin = v => Math.pow(v / 255, 2.2), fy = !!map.flipY;
      f = (u, v) => {
        u -= Math.floor(u); v -= Math.floor(v); if (fy) v = 1 - v;
        const o = (Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W))) * 4;
        return [lin(d[o]), lin(d[o + 1]), lin(d[o + 2])];
      };
    } catch (e) { f = null; }
    return (this.px[map.uuid] = f);
  },

  // ------------------------------------------------------------ the pattern
  /** its pattern, for the weapon's shader (repeats; sRGB values, turned linear in the shader) */
  texture(w) {
    if (this.textures[w.look]) return this.textures[w.look];
    const t = new THREE.CanvasTexture(this.canvas(w));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return (this.textures[w.look] = t);
  },
  canvas(w) {
    if (this.canvases[w.look]) return this.canvases[w.look];
    const S = 256, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    this.draw(cv.getContext('2d'), w, S, wrapRng(w.look));
    return (this.canvases[w.look] = cv);
  },
  /** the patterns. All of them repeat seamlessly (what crosses an edge comes back on the other side) */
  draw(g, w, S, R) {
    const c = w.c, fill = col => { g.fillStyle = col; g.fillRect(0, 0, S, S); };
    const tiled = fn => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy); };
    const grain = (a, n) => { for (let i = 0; i < (n || 1800); i++) { g.fillStyle = R() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.fillRect(R() * S, R() * S, 2, 2); } };
    const blobs = (n, rMin, rMax, cols) => {        // clumps of ellipses (camo, spots)
      const list = [];
      for (let i = 0; i < n; i++) {
        const x = R() * S, y = R() * S, r = rMin + R() * (rMax - rMin), col = cols[i % cols.length], parts = [];
        for (let k = 0; k < 6; k++) parts.push([x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r * 1.1, r * (0.45 + R() * 0.6), r * (0.3 + R() * 0.45), R() * Math.PI]);
        list.push({ col, parts });
      }
      for (const b of list) tiled((ox, oy) => { g.fillStyle = b.col; for (const p of b.parts) { g.beginPath(); g.ellipse(p[0] + ox, p[1] + oy, p[2], p[3], p[4], 0, Math.PI * 2); g.fill(); } });
    };
    switch (w.pat) {
      case 'solid': fill(c[0]); grain(0.035); break;
      case 'camo': fill(c[0]); blobs(30, 14, 30, [c[1], c[2], c[3]]); grain(0.04); break;
      case 'spots': fill(c[0]); blobs(9, 22, 40, [c[1]]); break;
      case 'checker': for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? c[1] : c[0]; g.fillRect(i * 32, j * 32, 32, 32); } grain(0.04); break;
      case 'marble': {
        fill(c[0]);
        g.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const y0 = R() * S, a = 10 + R() * 26, f = 1 + Math.floor(R() * 2), p = R() * 6.3, lw = 0.8 + R() * 2.5;
          g.strokeStyle = c[1]; g.globalAlpha = 0.25 + R() * 0.3; g.lineWidth = lw;
          for (const oy of [-S, 0, S]) { g.beginPath(); for (let x = 0; x <= S; x += 4) { const y = y0 + oy + Math.sin(x / S * Math.PI * 2 * f + p) * a + Math.sin(x / S * Math.PI * 2 * 3 + p * 2) * a * 0.25; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
        }
        g.globalAlpha = 1; grain(0.03); break;
      }
      case 'granite': {
        fill(c[0]);
        for (let i = 0; i < 6000; i++) { const s = 1 + R() * 2.4; g.fillStyle = R() < 0.55 ? c[1] : c[2]; g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(R() * S, R() * S, s, s); }
        g.globalAlpha = 1; break;
      }
      case 'glitch': {
        fill(c[0]);
        for (let i = 0; i < 90; i++) {
          const y = Math.floor(R() * S), h = 2 + Math.floor(R() * 6), x = R() * S, len = 12 + R() * 150;
          g.fillStyle = R() < 0.6 ? c[1] : c[2]; g.globalAlpha = 0.6 + R() * 0.4;
          g.fillRect(x, y, len, h); if (x + len > S) g.fillRect(x - S, y, len, h);
        }
        g.globalAlpha = 0.18; g.fillStyle = '#ffffff';
        for (let y = 0; y < S; y += 4) g.fillRect(0, y, S, 1);
        g.globalAlpha = 1; break;
      }
      case 'tiles': {
        fill(c[1]);
        for (let row = 0; row < 8; row++) for (let i = -1; i < 9; i++) {
          const x = i * 32 + (row % 2) * 16, y = row * 32, k = 0.82 + R() * 0.3;
          g.fillStyle = wrapShade(c[0], k);
          wrapRound(g, x + 2, y + 2, 28, 28, 4); g.fill();
          g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
          if (R() < 0.35) { g.beginPath(); g.moveTo(x + 4 + R() * 20, y + 3); g.lineTo(x + 6 + R() * 18, y + 14 + R() * 12); g.stroke(); }
        }
        grain(0.04); break;
      }
      case 'scales': {
        fill(c[1]);
        for (let row = -1; row < 17; row++) for (let i = -1; i < 9; i++) {
          const x = i * 32 + (row % 2 ? 16 : 0), y = row * 16;
          const gr = g.createRadialGradient(x + 16, y + 10, 2, x + 16, y + 16, 20);
          gr.addColorStop(0, wrapShade(c[0], 1.25)); gr.addColorStop(0.65, c[0]); gr.addColorStop(1, c[1]);
          g.fillStyle = gr; g.beginPath(); g.arc(x + 16, y + 16, 16, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.stroke();
        }
        break;
      }
      case 'foil': {
        fill(c[0]);
        const tris = [];
        for (let i = 0; i < 320; i++) { const x = R() * S, y = R() * S, r = 8 + R() * 26; tris.push([x, y, x + (R() - 0.5) * r * 2, y + (R() - 0.5) * r * 2, x + (R() - 0.5) * r * 2, y + (R() - 0.5) * r * 2, R() < 0.5 ? '#ffffff' : c[1], 0.08 + R() * 0.22]); }
        for (const t of tris) tiled((ox, oy) => { g.fillStyle = t[6]; g.globalAlpha = t[7]; g.beginPath(); g.moveTo(t[0] + ox, t[1] + oy); g.lineTo(t[2] + ox, t[3] + oy); g.lineTo(t[4] + ox, t[5] + oy); g.fill(); });
        g.globalAlpha = 1; break;
      }
      case 'stripes': {
        fill(c[0]);
        const list = [];
        for (let i = 0; i < 12; i++) list.push([i * S / 12 + (R() - 0.5) * 10, 3 + R() * 7, 6 + R() * 10, R() * 6.3, 1 + Math.floor(R() * 3)]);
        g.fillStyle = c[1];
        for (const s of list) for (const ox of [-S, 0, S]) {
          g.beginPath();
          for (let y = 0; y <= S; y += 4) { const x = s[0] + ox + Math.sin(y / S * Math.PI * 2 * s[4] + s[3]) * s[2]; y ? g.lineTo(x, y) : g.moveTo(x, y); }
          for (let y = S; y >= 0; y -= 4) { const wdt = s[1] * (0.4 + 0.6 * Math.abs(Math.sin(y / S * Math.PI * 2 + s[3]))); g.lineTo(s[0] + ox + Math.sin(y / S * Math.PI * 2 * s[4] + s[3]) * s[2] + wdt, y); }
          g.fill();
        }
        break;
      }
      case 'carbon': {
        for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
          const x = i * 16, y = j * 16, horiz = (i + j) % 2 === 0;
          const gr = horiz ? g.createLinearGradient(x, y, x, y + 16) : g.createLinearGradient(x, y, x + 16, y);
          gr.addColorStop(0, c[1]); gr.addColorStop(0.5, c[0]); gr.addColorStop(1, c[1]);
          g.fillStyle = gr; g.fillRect(x, y, 16, 16);
        }
        break;
      }
      case 'crystal': {
        const bg = g.createLinearGradient(0, 0, 0, S); bg.addColorStop(0, c[0]); bg.addColorStop(0.5, wrapShade(c[0], 1.4)); bg.addColorStop(1, c[0]);
        g.fillStyle = bg; g.fillRect(0, 0, S, S);
        const shards = [];
        for (let i = 0; i < 46; i++) shards.push([R() * S, R() * S, 6 + R() * 16, 30 + R() * 90, R() < 0.5 ? c[1] : c[2], 0.35 + R() * 0.5]);
        for (const s of shards) tiled((ox, oy) => {
          const x = s[0] + ox, y = s[1] + oy, gr = g.createLinearGradient(x, y - s[3] / 2, x, y + s[3] / 2);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, s[4]); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.globalAlpha = s[5]; g.fillStyle = gr;
          g.beginPath(); g.moveTo(x, y - s[3] / 2); g.lineTo(x + s[2] / 2, y); g.lineTo(x, y + s[3] / 2); g.lineTo(x - s[2] / 2, y); g.fill();
        });
        g.globalAlpha = 1;
        for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + R() * 0.6})`; const s = 0.8 + R() * 1.8; g.fillRect(R() * S, R() * S, s, s); }
        break;
      }
      case 'swirl': {
        fill(c[0]);
        const sp = [];
        for (let i = 0; i < 24; i++) sp.push([R() * S, R() * S, 8 + R() * 16, R() * 6.3, R() < 0.5 ? 1 : -1, 2.5 + R() * 3.5]);
        g.strokeStyle = c[1]; g.fillStyle = c[1]; g.lineCap = 'round';
        for (const s of sp) tiled((ox, oy) => {
          g.lineWidth = s[5]; g.beginPath();
          for (let a = 0; a < Math.PI * 3.2; a += 0.15) { const r = s[2] * (1 - a / (Math.PI * 3.6)), x = s[0] + ox + Math.cos(s[3] + a * s[4]) * r, y = s[1] + oy + Math.sin(s[3] + a * s[4]) * r; a ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke();
          g.beginPath(); g.arc(s[0] + ox + Math.cos(s[3]) * s[2] * 1.35, s[1] + oy + Math.sin(s[3]) * s[2] * 1.35, s[5] * 0.9, 0, Math.PI * 2); g.fill();
        });
        break;
      }
      case 'poly': {
        const n = 8, cell = S / n, J = [];
        for (let i = 0; i < n; i++) { J.push([]); for (let j = 0; j < n; j++) J[i].push([(R() - 0.5) * cell * 0.7, (R() - 0.5) * cell * 0.7]); }
        const P = (i, j) => { const q = J[((i % n) + n) % n][((j % n) + n) % n]; return [i * cell + q[0], j * cell + q[1]]; };
        for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) {
          const a = P(i, j), b = P(i + 1, j), d = P(i, j + 1), e = P(i + 1, j + 1);
          for (const t of [[a, b, e], [a, e, d]]) {
            const k = 0.78 + R() * 0.4;
            g.fillStyle = wrapShade(c[Math.floor(R() * c.length)], k);
            g.beginPath(); g.moveTo(t[0][0], t[0][1]); g.lineTo(t[1][0], t[1][1]); g.lineTo(t[2][0], t[2][1]); g.closePath(); g.fill();
            g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke();
          }
        }
        break;
      }
      case 'crackle': case 'lava': {
        // cells (a repeating Voronoi): the edges between them are the cracks
        const pts = [], N = 22, img = g.createImageData(S, S), A = wrapRgb(c[0]), B = wrapRgb(c[1]), lava = w.pat === 'lava';
        for (let i = 0; i < N; i++) pts.push([R() * S, R() * S]);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          let d1 = 1e9, d2 = 1e9;
          for (const p of pts) {
            let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
            if (dx > S / 2) dx = S - dx;
            if (dy > S / 2) dy = S - dy;
            const d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
          const e = Math.sqrt(d2) - Math.sqrt(d1), k = lava ? Math.max(0, 1 - e / 7) ** 1.6 : (e < 1.8 ? 1 : 0), m = lava ? 0.85 + 0.15 * Math.sin(x * 0.3) * Math.sin(y * 0.27) : 0.9 + 0.1 * Math.sin(x * 0.21 + y * 0.13);
          const o = (y * S + x) * 4;
          img.data[o] = A[0] * m + (B[0] - A[0] * m) * k; img.data[o + 1] = A[1] * m + (B[1] - A[1] * m) * k; img.data[o + 2] = A[2] * m + (B[2] - A[2] * m) * k; img.data[o + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        grain(0.03);
        break;
      }
      case 'gradient': {
        const gr = g.createLinearGradient(0, 0, 0, S);
        gr.addColorStop(0, c[0]); gr.addColorStop(0.5, c[1]); gr.addColorStop(1, c[0]);
        g.fillStyle = gr; g.fillRect(0, 0, S, S); grain(0.03); break;
      }
      case 'stars': {
        fill(c[0]);
        const star = (x, y, r) => { g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, rr = k % 2 ? r * 0.55 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
        g.fillStyle = c[1];
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) star(i * 64 + (j % 2) * 32, j * 64, 22);
        g.globalAlpha = 0.5;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(i * 64 + 32 - (j % 2) * 32 + 32, j * 64 + 32, 4, 0, Math.PI * 2); g.fill(); }
        g.globalAlpha = 1; break;
      }
      case 'hex': {
        fill(c[0]);
        const r = 18.48, k = 25.6 / (1.5 * r);
        g.strokeStyle = c[1]; g.lineWidth = 2.5; g.shadowColor = c[1]; g.shadowBlur = 6;
        g.save(); g.scale(1, k);
        for (let row = -1; row <= 10; row++) for (let i = -1; i <= 8; i++) {
          const cx = i * 32 + (row % 2 ? 16 : 0), cy = row * 1.5 * r;
          g.beginPath(); for (let q = 0; q < 6; q++) { const a = Math.PI / 6 + q * Math.PI / 3; g.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86); } g.closePath(); g.stroke();
        }
        g.restore(); g.shadowBlur = 0; break;
      }
      case 'circuit': {
        fill(c[0]);
        const traces = [];
        for (let i = 0; i < 46; i++) {
          let x = Math.floor(R() * 16) * 16, y = Math.floor(R() * 16) * 16;
          const pts = [[x, y]];
          for (let k = 0, n = 3 + Math.floor(R() * 5); k < n; k++) { if (R() < 0.5) x += (R() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(R() * 3)); else y += (R() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(R() * 3)); pts.push([x, y]); }
          traces.push(pts);
        }
        g.strokeStyle = c[1]; g.fillStyle = c[1]; g.lineWidth = 2.2; g.shadowColor = c[1]; g.shadowBlur = 5;
        for (const t of traces) tiled((ox, oy) => {
          g.beginPath(); t.forEach((p, i) => (i ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy))); g.stroke();
          for (const p of [t[0], t[t.length - 1]]) { g.beginPath(); g.arc(p[0] + ox, p[1] + oy, 3.2, 0, Math.PI * 2); g.fill(); }
        });
        g.shadowBlur = 0; break;
      }
      case 'cubes': {
        fill(c[0]);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
          const x = i * 32, y = j * 32;
          g.globalAlpha = 0.3 + R() * 0.55; g.fillStyle = c[1]; wrapRound(g, x + 4, y + 4, 24, 24, 6); g.fill();
          g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; wrapRound(g, x + 7, y + 7, 12, 4, 2); g.fill();
        }
        g.globalAlpha = 1; break;
      }
      case 'galaxy': {
        fill(c[0]);
        const neb = [];
        for (let i = 0; i < 16; i++) neb.push([R() * S, R() * S, 40 + R() * 70, R() < 0.5 ? c[1] : c[2]]);
        for (const n of neb) tiled((ox, oy) => {
          const gr = g.createRadialGradient(n[0] + ox, n[1] + oy, 0, n[0] + ox, n[1] + oy, n[2]);
          gr.addColorStop(0, n[3] + '88'); gr.addColorStop(1, n[3] + '00');
          g.fillStyle = gr; g.fillRect(n[0] + ox - n[2], n[1] + oy - n[2], n[2] * 2, n[2] * 2);
        });
        for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + R() * 0.65})`; const s = 0.6 + R() * 1.7; g.fillRect(R() * S, R() * S, s, s); }
        break;
      }
      default: fill(c[0]);
    }
  },

  // ------------------------------------------------------------ its picture: a rolled-up sheet
  /** the picture on its card (their reference: the sheet lies tilted back and its bottom edge is
      rolled up toward you, showing the sheet's back) */
  roll(w, inv) {
    if (!w) return '';
    const key = w.look + (inv ? '_i' : '');
    if (this.rolls[key]) return this.rolls[key];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7080, 0.95));
    const dl = new THREE.DirectionalLight(0xffffff, 1.05); dl.position.set(-1.5, 3, 3.5); scene.add(dl);
    const geo = this.rollGeometry(), L = geo.userData.len;
    const tex = new THREE.CanvasTexture(this.canvas(w));
    tex.encoding = THREE.sRGBEncoding; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1.25, 1.25 * L); tex.anisotropy = 4;
    const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
    // (the front: the body's pattern; the back and the roll: the second colour; Inverted the other
    // way round. A glowing side glows)
    const back = lin(w.clear ? '#151515' : w.b || wrapShade(w.c[0], 0.62));      // (see-through: black, as Rivals draws it)
    const pat = new THREE.MeshStandardMaterial({ map: tex, roughness: clamp(0.62 - (w.shine || 0) * 0.5, 0.08, 1), metalness: (w.shine || 0) * 0.25 });
    if (w.neon === 'a') { pat.emissive = new THREE.Color(1, 1, 1); pat.emissiveMap = tex; pat.emissiveIntensity = 0.75; }
    const col = new THREE.MeshStandardMaterial({ color: back, roughness: 0.55 });
    if (w.neon === 'b') { col.emissive = back.clone(); col.emissiveIntensity = 0.75; }
    const front = inv ? col : pat, backMat = inv ? pat : col, coreCol = inv ? lin(w.c[0]) : back;
    front.side = THREE.FrontSide; backMat.side = THREE.BackSide;
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(geo, front), new THREE.Mesh(geo, backMat));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(geo.userData.r * 0.86, geo.userData.r * 0.86, 0.985, 28), new THREE.MeshStandardMaterial({ color: coreCol.clone().multiplyScalar(0.8), roughness: 0.6, emissive: w.neon === (inv ? 'a' : 'b') ? coreCol.clone().multiplyScalar(0.5) : new THREE.Color(0) }));
    core.rotation.z = Math.PI / 2; core.position.set(0, geo.userData.cy, geo.userData.cz);
    grp.add(core);
    grp.rotation.set(0.1, 0.36, -0.05);
    scene.add(grp);
    const src = UI.shoot(scene, grp, 256, 256, 1.06);
    tex.dispose(); front.dispose(); backMat.dispose(); core.geometry.dispose(); core.material.dispose();
    return (this.rolls[key] = src);
  },
  /** the sheet, side on (y up, z toward you): flat from the top back down to B, then curled
      forward and up round a roll a little more than once */
  rollGeometry() {
    if (this._geo) return this._geo;
    const T = [0.62, -0.44], B = [-0.2, 0.08], r0 = 0.15, turns = 1.3;
    let dy = B[0] - T[0], dz = B[1] - T[1];
    const Lf = Math.hypot(dy, dz); dy /= Lf; dz /= Lf;
    const ny = dz, nz = -dy;                                // the sheet's front, toward you
    const cy = B[0] + ny * r0, cz = B[1] + nz * r0, phiMax = turns * Math.PI * 2, L = Lf + r0 * phiMax * 0.95;
    const geo = new THREE.PlaneGeometry(1, 1, 30, 170), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), s = (0.5 - pos.getY(i)) * L;
      let y, z;
      if (s <= Lf) {
        y = T[0] + dy * s; z = T[1] + dz * s;
        z += Math.sin(x * 6.5 + 0.8) * 0.03 * Math.pow(1 - s / Lf, 2);       // (the top edge waves a little)
      } else {
        const phi = (s - Lf) / r0, r = r0 * (1 - 0.12 * phi / (Math.PI * 2));
        y = cy + r * (-Math.cos(phi) * ny + Math.sin(phi) * dy);
        z = cz + r * (-Math.cos(phi) * nz + Math.sin(phi) * dz);
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    geo.userData = { len: L, r: r0, cy, cz };
    return (this._geo = geo);
  }
};

function wrapRng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function wrapRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/** a colour made lighter (k > 1) or darker (k < 1) */
function wrapShade(h, k) { const c = wrapRgb(h).map(v => Math.max(0, Math.min(255, Math.round(v * k)))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }
function wrapRound(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
