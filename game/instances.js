/* =====================================================================
   instances.js — Roblox Studio's objects inside a part (their ask,
   2026-12-18: "add BillboardGui and SurfaceGui or like proximityprompt any
   other like roblox studio so I can edit lobby or any other map"). A part
   keeps them in its properties (its 13th entry's k: a list), so they move,
   copy, paste, undo, go to everyone editing and get published with it
   (studio.js; server.js sdKids checks them the same way, from the schema
   below). Each: { i: its id, c: its class, n: its Name, its properties };
   a GUI's TextLabels and Frames in its own k.
     SurfaceGui       drawn on one face of its part. Light Influence 0: it
                      glows (as the lobby's signs), 1: lit as its part is
     BillboardGui     over its part, turned to the camera: Size and Offset in
                      studs (the Studio's units), Always On Top, Max Distance
     TextLabel        in a GUI: its text always fits its box, wrapped at the
                      spaces (Roblox's TextScaled); Position and Size as
                      Roblox's Scale (0 to 1 of the GUI); background, outline
     Frame            in a GUI: a box of colour
     ProximityPrompt  near its part, the use key (E; on a phone, a tap on it)
                      does its Action. There are no scripts here, so the
                      Action is one of the game's: the Avatar Editor, the
                      Shooting Range, back to the Lobby, a Teleport onto a part
                      by its Name, a Message, a page of the website. Trigger:
                      the key, or walking into the part (the range door's)
     PointLight       a light at its part's middle (the first 12 of a map)
   ===================================================================== */
'use strict';

/* each class: in (what it goes in: a part, or those GUIs), p: [key, type, options, default] (num and v2/v3: [min, max,
   decimal places]; text: its longest; enum: its values). Kept plain JSON between the marks: server.js reads it */
const INST_SCHEMA = /*SCHEMA*/{
  "SurfaceGui": { "in": ["part"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["li", "num", [0, 1, 2], 0], ["on", "bool", 0, true]] },
  "BillboardGui": { "in": ["part"], "p": [["sz", "v2", [0.1, 60, 3], [4, 1.5]], ["off", "v3", [-60, 60, 3], [0, 2, 0]], ["top", "bool", 0, false], ["far", "num", [0, 2000, 1], 0], ["on", "bool", 0, true]] },
  "TextLabel": { "in": ["SurfaceGui", "BillboardGui"], "p": [["t", "text", 200, "Label"], ["tc", "col", 0, "#ffffff"], ["f", "enum", ["fredoka", "montserrat", "inter"], "fredoka"], ["b", "bool", 0, true], ["xa", "enum", ["c", "l", "r"], "c"], ["sc", "col", 0, "#000000"], ["st", "num", [0, 1, 2], 1], ["bg", "col", 0, "#151a24"], ["bt", "num", [0, 1, 2], 0], ["pos", "v2", [-1, 2, 3], [0, 0]], ["size", "v2", [0, 2, 3], [1, 1]], ["on", "bool", 0, true]] },
  "Frame": { "in": ["SurfaceGui", "BillboardGui"], "p": [["bg", "col", 0, "#151a24"], ["bt", "num", [0, 1, 2], 0], ["pos", "v2", [-1, 2, 3], [0, 0]], ["size", "v2", [0, 2, 3], [1, 1]], ["on", "bool", 0, true]] },
  "ProximityPrompt": { "in": ["part"], "p": [["at", "text", 40, "Interact"], ["ot", "text", 40, ""], ["act", "enum", ["none", "avatar", "range", "lobby", "tp", "msg", "page"], "none"], ["arg", "text", 120, ""], ["trig", "enum", ["key", "touch"], "key"], ["hold", "num", [0, 10, 2], 0], ["dist", "num", [0.5, 60, 2], 5], ["on", "bool", 0, true]] },
  "PointLight": { "in": ["part"], "p": [["col", "col", 0, "#fff1d6"], ["br", "num", [0, 10, 2], 1], ["rg", "num", [0.5, 40, 2], 8], ["on", "bool", 0, true]] }
}/*END*/;
const INST_MAX = 16;            // objects in a part, or in a GUI
const INST_LIGHTS = 12;         // a map's PointLights that shine (each one costs every lit surface a little)
const INST_PPU = 100;           // a GUI's pixels a unit (two studs; fewer on a big one)
const INST_FONTS = { fredoka: 'Fredoka, Inter, sans-serif', montserrat: 'Montserrat, Inter, sans-serif', inter: 'Inter, sans-serif' };
const INST_GUIS = ['SurfaceGui', 'BillboardGui'];
/* how the Studio shows them: the icon (studioui.js SDU_ICONS), what it's for, each property's label, its group (Roblox's
   Data, Appearance, Text, Behavior, Transform), a tip, an enum's names */
const INST_UI = {
  SurfaceGui: { ic: 'sgui', tip: 'Drawn on one face of its part: put TextLabels and Frames in it', p: {
    face: ['Face', 'Data', 'Which side of the part it\'s on', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]],
    li: ['Light Influence', 'Appearance', '0: it glows, as the lobby\'s signs; 1: lit as its part is'], on: ['Enabled', 'Behavior'] } },
  BillboardGui: { ic: 'bgui', tip: 'Floats over its part, turned to the camera: put TextLabels and Frames in it', p: {
    sz: ['Size', 'Data', 'How wide and tall, in studs'], off: ['Offset', 'Data', 'From the middle of its part, in studs (X, Y, Z)'],
    top: ['Always On Top', 'Behavior', 'Seen through walls'], far: ['Max Distance', 'Behavior', 'Not seen from further away than this many studs (0: from anywhere)'], on: ['Enabled', 'Behavior'] } },
  TextLabel: { ic: 'tlabel', tip: 'Text in a GUI: it always fits its box', p: {
    t: ['Text', 'Text'], tc: ['Text Color', 'Text'], f: ['Font', 'Text', '', [['fredoka', 'Fredoka'], ['montserrat', 'Montserrat'], ['inter', 'Inter']]], b: ['Bold', 'Text'],
    xa: ['Text X Alignment', 'Text', '', [['c', 'Center'], ['l', 'Left'], ['r', 'Right']]], sc: ['Text Stroke Color', 'Text', 'The outline round the letters'],
    st: ['Text Stroke Transparency', 'Text', '1: no outline, 0: a solid one'], bg: ['Background Color', 'Appearance'], bt: ['Background Transparency', 'Appearance', '1: no background'],
    pos: ['Position', 'Transform', 'Where its top-left corner is: 0 to 1 of the GUI (X, Y)'], size: ['Size', 'Transform', '0 to 1 of the GUI (X, Y)'], on: ['Visible', 'Behavior'] } },
  Frame: { ic: 'frame', tip: 'A box of colour in a GUI (a stripe, a plate)', p: {
    bg: ['Background Color', 'Appearance'], bt: ['Background Transparency', 'Appearance'], pos: ['Position', 'Transform', 'Its top-left corner: 0 to 1 of the GUI (X, Y)'],
    size: ['Size', 'Transform', '0 to 1 of the GUI (X, Y)'], on: ['Visible', 'Behavior'] } },
  ProximityPrompt: { ic: 'prompt', tip: 'Near its part, the use key (E) does its Action', p: {
    at: ['Action Text', 'Data', 'What the prompt says it does'], ot: ['Object Text', 'Data', 'What it\'s on (shown smaller)'],
    act: ['Action', 'Behavior', 'What it does (there are no scripts: the game\'s own)', [['none', 'Nothing'], ['avatar', 'Avatar Editor'], ['range', 'Shooting Range'], ['lobby', 'Back to the Lobby'], ['tp', 'Teleport'], ['msg', 'Message'], ['page', 'Website page']]],
    arg: ['Target', 'Behavior'], trig: ['Trigger', 'Behavior', '', [['key', 'The use key (E)'], ['touch', 'Walking into the part']]],
    hold: ['Hold Duration', 'Behavior', 'Seconds the key is held (0: a press)'], dist: ['Max Activation Distance', 'Behavior', 'How near, in studs, from the middle of its part'], on: ['Enabled', 'Behavior'] } },
  PointLight: { ic: 'bulb', tip: 'A light at its part\'s middle', p: {
    col: ['Color', 'Appearance'], br: ['Brightness', 'Appearance'], rg: ['Range', 'Appearance', 'How far it reaches, in studs'], on: ['Enabled', 'Behavior'] } }
};
/** the properties that are lengths: kept in the game's units, shown and typed in studs (studio.js SD_STUD, their ask
    2026-12-21: "use studs instead of meters") */
const INST_LEN = { BillboardGui: ['sz', 'off', 'far'], ProximityPrompt: ['dist'], PointLight: ['rg'] };
/** what a prompt's Target is, by its Action (none: it has none) */
const INST_ARG = { tp: ['Part Name', 'The Name of the part to land on'], msg: ['Message', 'Said in the chat, to whoever used it'], page: ['Page', 'A page of the website: /home, /my/avatar, /friends, /private-server, /account'] };
/* a SurfaceGui's faces, as Roblox's (in its part's own frame): n out of it, r to the right and u up as you read it, its
   width and height (which of the part's sizes) */
const INST_FACES = {
  F: { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0], w: 3, h: 4 }, B: { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0], w: 3, h: 4 },
  R: { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0], w: 5, h: 4 }, L: { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0], w: 5, h: 4 },
  T: { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1], w: 3, h: 5 }, U: { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1], w: 3, h: 5 }
};
const instId = () => Math.random().toString(36).slice(2, 8);
const instNum = (v, o) => { const p = 10 ** o[2]; return Math.round((v < o[0] ? o[0] : v > o[1] ? o[1] : v) * p) / p; };
/** one property as it's kept: v if it's good, else its default */
function instVal(v, ty, op, def) {
  switch (ty) {
    case 'num': return typeof v === 'number' && Number.isFinite(v) ? instNum(v, op) : def;
    case 'bool': return typeof v === 'boolean' ? v : v === 1 ? true : v === 0 ? false : def;
    case 'col': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def;
    case 'enum': return op.includes(v) ? v : def;
    case 'text': return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, op) : def;
    case 'v2': case 'v3': {
      const n = ty === 'v2' ? 2 : 3;
      return Array.isArray(v) && v.length === n && v.every(x => typeof x === 'number' && Number.isFinite(x)) ? v.map(x => instNum(x, op)) : def.slice();
    }
  }
  return def;
}
/** an object as it's kept (in: the class of what it's in, 'part' for a part; ids: those taken there): every property, the
    good ones as they are; null if it can't go there */
function instClean(o, inside, ids) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const S = INST_SCHEMA[o.c];
  if (!S || !S.in.includes(inside) || typeof o.i !== 'string' || !/^[a-z0-9]{1,10}$/i.test(o.i) || (ids && ids.has(o.i))) return null;
  if (ids) ids.add(o.i);
  const out = { i: o.i, c: o.c };
  if (typeof o.n === 'string') { const n = o.n.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 32); if (n) out.n = n; }
  for (const [k, ty, op, def] of S.p) out[k] = instVal(o[k], ty, op, Array.isArray(def) ? def.slice() : def);
  if (INST_GUIS.includes(o.c)) {
    const mine = new Set(), kids = Array.isArray(o.k) ? o.k.slice(0, INST_MAX).map(x => instClean(x, o.c, mine)).filter(Boolean) : [];
    if (kids.length) out.k = kids;
  }
  return out;
}
/** a copy of an object with new ids (its kids' too): pasted, duplicated */
function instFresh(o) {
  const n = JSON.parse(JSON.stringify(o));
  n.i = instId();
  if (Array.isArray(n.k)) n.k = n.k.map(instFresh);
  return n;
}
/** a part's list of objects, each as it's kept */
function instCleanList(list) {
  const ids = new Set();
  return Array.isArray(list) ? list.slice(0, INST_MAX).map(x => instClean(x, 'part', ids)).filter(Boolean) : [];
}

// ---------------------------------------------------------------- a GUI's picture
/** a GUI's TextLabels and Frames, in order (the last on top), on a canvas W x H */
function instDraw(g, W, H, kids) {
  g.clearRect(0, 0, W, H);
  for (const k of kids) {
    if (k.on === false) continue;
    const x = k.pos[0] * W, y = k.pos[1] * H, w = k.size[0] * W, h = k.size[1] * H;
    if (!(w > 0.5 && h > 0.5)) continue;
    if (k.bt < 1) { g.globalAlpha = 1 - k.bt; g.fillStyle = k.bg; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
    if (k.c === 'TextLabel' && k.t.trim()) instText(g, k, x, y, w, h);
  }
}
/** a TextLabel's text: the biggest size that fits its box, wrapped at the spaces (Roblox's TextScaled) */
function instText(g, k, x, y, w, h) {
  const font = s => `${k.b ? 700 : 500} ${s}px ${INST_FONTS[k.f] || INST_FONTS.fredoka}`;
  const pad = Math.min(w * 0.04, h * 0.25), maxW = Math.max(1, w - pad * 2), words = k.t.trim().split(/\s+/);
  let lo = 2, hi = Math.max(2, Math.floor(h * 0.86)), best = null;
  while (lo <= hi) {
    const s = (lo + hi) >> 1;
    g.font = font(s);
    const lines = instWrap(g, words, maxW);
    if (lines && lines.length * s * 1.14 <= h * 0.94) { best = { s, lines }; lo = s + 1; } else hi = s - 1;
  }
  if (!best) return;
  const { s, lines } = best, lh = s * 1.14, ax = k.xa === 'l' ? x + pad : k.xa === 'r' ? x + w - pad : x + w / 2;
  g.font = font(s);
  g.textAlign = k.xa === 'l' ? 'left' : k.xa === 'r' ? 'right' : 'center';
  g.textBaseline = 'middle';
  let ty = y + (h - lines.length * lh) / 2 + lh / 2 + s * 0.04;
  for (const line of lines) {
    if (k.st < 1) {
      g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, s * 0.08);
      g.globalAlpha = 1 - k.st; g.strokeStyle = k.sc; g.strokeText(line, ax, ty); g.globalAlpha = 1;
    }
    g.fillStyle = k.tc; g.fillText(line, ax, ty);
    ty += lh;
  }
}
/** words in lines no wider than maxW at the canvas's font (null: one word is wider by itself) */
function instWrap(g, words, maxW) {
  const lines = [];
  let line = '';
  for (const wd of words) {
    if (g.measureText(wd).width > maxW) return null;
    const t = line ? line + ' ' + wd : wd;
    if (g.measureText(t).width <= maxW) line = t;
    else { lines.push(line); line = wd; }
  }
  if (line) lines.push(line);
  return lines;
}

const _iv = new THREE.Vector3(), _iw = new THREE.Vector3(), _iq = new THREE.Quaternion(), _ie = new THREE.Euler(), _iOne = new THREE.Vector3(1, 1, 1);
/** a part's rotation (its Orientation, Roblox's order: y, then x, then z) */
function instQuat(o, q) {
  q = q || new THREE.Quaternion();
  const D = Math.PI / 180;
  return Array.isArray(o) ? q.setFromEuler(_ie.set(o[0] * D, o[1] * D, o[2] * D, 'YXZ')) : q.identity();
}

const Inst = {
  objs: [],             // what's built for the map now (three.js objects in its group)
  prompts: [],          // { k (the ProximityPrompt), b (its part), c (its part's middle), q (its turn), armed (a touch one: out of it since) }
  bills: [],            // BillboardGuis with a Max Distance: { o, far }
  tex: new Map(),       // drawn GUIs: key -> { tex, canvas, draw, used }
  cur: null, hold: 0, needUp: false, had: false, tap: false,

  init() {
    // (a phone: a tap on the prompt is the key; held, for one with a Hold Duration. Only the prompt it's showing: CSS #prompt.tap)
    const el = document.getElementById('prompt');
    if (el) {
      el.addEventListener('pointerdown', e => {
        if (!this.cur || this.cur.k.trig !== 'key' || G.uiOpen || !this.html || UI.promptHtml !== this.html) return;
        e.preventDefault(); e.stopPropagation();
        this.tap = true;
        if (!(this.cur.k.hold > 0)) { const pr = this.cur; this.cur = null; this.fire(pr); }
      });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, () => { this.tap = false; });
    }
    // (the fonts the signs use may come after the map's drawn: drawn again then)
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { for (const e of this.tex.values()) { e.draw(); e.tex.needsUpdate = true; } });
  },

  // ---------------------------------------------------------------- built with the map (World.setBoxes)
  clear() {
    for (const o of this.objs) {
      if (o.parent) o.parent.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    }
    this.objs = []; this.prompts = []; this.bills = [];
    this.cur = null; this.hold = 0;
  },
  /** every part's objects, drawn (boxes: the map's parts, as World.setBoxes has them) */
  build(boxes, group) {
    this.clear();
    for (const e of this.tex.values()) e.used = false;
    let lights = 0;
    for (const b of boxes) {
      const pr = b && b[12];
      if (!pr || !Array.isArray(pr.k) || !pr.k.length) continue;
      const pos = new THREE.Vector3(b[0], b[1], b[2]), q = instQuat(b[11]);
      for (const k of instCleanList(pr.k)) {
        if (!k.on) continue;
        if (k.c === 'SurfaceGui') this.addSurface(b, k, pos, q, group);
        else if (k.c === 'BillboardGui') this.addBillboard(k, pos, group);
        else if (k.c === 'ProximityPrompt') this.prompts.push({ k, b, c: pos.clone(), q: q.clone(), armed: true });
        else if (k.c === 'PointLight' && lights < INST_LIGHTS && k.br > 0) {
          lights++;
          const l = new THREE.PointLight(k.col, k.br, k.rg, 1.4);
          l.position.copy(pos);
          group.add(l); this.objs.push(l);
        }
      }
    }
    for (const [key, e] of this.tex) if (!e.used) { e.tex.dispose(); this.tex.delete(key); }
  },
  /** a GUI's picture, w x h units: drawn, or the same one again */
  texFor(gui, w, h) {
    const kids = (gui.k || []).filter(x => x.on);
    if (!kids.length || !(w > 0 && h > 0)) return null;
    const cap = gui.c === 'BillboardGui' ? 1024 : 2048;
    let ppu = Math.min(INST_PPU, cap / Math.max(w, h));
    if (w * h * ppu * ppu > 2.2e6) ppu = Math.sqrt(2.2e6 / (w * h));
    const W = Math.max(4, Math.round(w * ppu)), H = Math.max(4, Math.round(h * ppu));
    const key = JSON.stringify([W, H, kids]);
    let e = this.tex.get(key);
    if (!e) {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const draw = () => instDraw(cv.getContext('2d'), W, H, kids);
      draw();
      const t = new THREE.CanvasTexture(cv);
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      e = { tex: t, canvas: cv, draw };
      this.tex.set(key, e);
    }
    e.used = true;
    return e.tex;
  },
  addSurface(b, k, pos, q, group) {
    const F = INST_FACES[k.face] || INST_FACES.F, w = b[F.w], h = b[F.h], tx = this.texFor(k, w, h);
    if (!tx) return;
    const li = k.li, off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, depthWrite: false };
    const mat = li > 0
      ? new THREE.MeshLambertMaterial(Object.assign({ map: tx, color: new THREE.Color(li, li, li), emissiveMap: tx, emissive: new THREE.Color(1 - li, 1 - li, 1 - li) }, off))
      : new THREE.MeshBasicMaterial(Object.assign({ map: tx, toneMapped: false }, off));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const n = F.n, half = [b[3] / 2 + 0.012, b[4] / 2 + 0.012, b[5] / 2 + 0.012];
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...F.r), new THREE.Vector3(...F.u), new THREE.Vector3(...n))
      .setPosition(n[0] * half[0], n[1] * half[1], n[2] * half[2]);
    new THREE.Matrix4().compose(pos, q, _iOne).multiply(basis).decompose(m.position, m.quaternion, m.scale);
    m.renderOrder = 2;
    m.userData.inst = k.c;
    group.add(m); this.objs.push(m);
  },
  addBillboard(k, pos, group) {
    const [w, h] = k.sz, tx = this.texFor(k, w, h);
    if (!tx) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: !k.top, toneMapped: false, fog: false }));
    s.scale.set(w, h, 1);
    s.position.set(pos.x + k.off[0], pos.y + k.off[1], pos.z + k.off[2]);
    if (k.top) s.renderOrder = 999;
    s.userData.inst = k.c;
    group.add(s); this.objs.push(s);
    if (k.far > 0) this.bills.push({ o: s, far: k.far });
  },
  /** every frame: a BillboardGui further off than its Max Distance isn't seen */
  frame(cam) {
    for (const e of this.bills) e.o.visible = cam.position.distanceTo(e.o.position) <= e.far;
  },

  // ---------------------------------------------------------------- ProximityPrompts
  /** is a body's middle (pos: its feet) inside a prompt's part (a little round it)? */
  inside(pr, pos) {
    const b = pr.b;
    _iv.set(pos.x - pr.c.x, pos.y + 0.6 - pr.c.y, pos.z - pr.c.z).applyQuaternion(_iq.copy(pr.q).invert());
    return Math.abs(_iv.x) <= b[3] / 2 + 0.3 && Math.abs(_iv.y) <= b[4] / 2 + 0.6 && Math.abs(_iv.z) <= b[5] / 2 + 0.3;
  },
  /** each frame you can walk (the lobby, the range, a test in the Map Studio): the nearest prompt in reach, what it shows
      (null: none), its key or tap and hold; a touch one that's walked into, done. The caller shows what it returns */
  tick(dt, p) {
    const h = this.tick1(dt, p);
    this.html = h;
    const el = document.getElementById('prompt');
    if (el) el.classList.toggle('tap', !!h && Input.scheme === 'touch');
    return h;
  },
  tick1(dt, p) {
    if (!p || !p.alive || G.uiOpen || Chat.isTyping()) { this.cur = null; this.hold = 0; return null; }
    let best = null, bd = Infinity;
    const eye = _iw.set(p.pos.x, p.pos.y + 1, p.pos.z);
    for (const pr of this.prompts) {
      if (pr.k.trig === 'touch') {
        // (walked into: done once, then not again until you've come out of it)
        const on = this.inside(pr, p.pos);
        if (on && pr.armed) { pr.armed = false; this.fire(pr); return null; }
        if (!on) pr.armed = true;
        continue;
      }
      const d = eye.distanceTo(pr.c);
      if (d <= pr.k.dist && d < bd) { bd = d; best = pr; }
    }
    if (best !== this.cur) { this.cur = best; this.hold = 0; this.needUp = Input.down('Act:use'); }
    if (!best) return null;
    const k = best.k, held = Input.down('Act:use') || this.tap;
    if (!held) this.needUp = false;
    if (k.hold > 0) {
      if (held && !this.needUp) {
        this.hold += dt;
        if (this.hold >= k.hold) { this.hold = 0; this.needUp = true; this.fire(best); return null; }
      } else this.hold = 0;
    } else if (Input.pressed('Act:use') && !this.needUp) { this.fire(best); return null; }
    const touch = Input.scheme === 'touch', key = touch ? 'Tap' : escapeHtml(Binds.label('use'));
    return `<b>${key}</b> ${escapeHtml(k.at || 'Interact')}${k.ot ? ` <small class="pp-ot">${escapeHtml(k.ot)}</small>` : ''}`
      + (k.hold > 0 ? `<i class="pp-bar"><i style="width:${Math.round(Math.min(1, this.hold / k.hold) * 100)}%"></i></i>` : '');
  },
  /** tick, for a place where nothing else uses the prompt: shows it (and takes it away once it's gone) */
  tickUi(dt, p) {
    const h = this.tick(dt, p);
    if (h || this.had) UI.prompt(h);
    this.had = !!h;
  },
  /** out of a place that ticked (a test stopped): no prompt left up */
  stop() {
    if (this.had || this.html) UI.prompt(null);
    this.had = false; this.html = null; this.cur = null; this.hold = 0; this.tap = false;
    const el = document.getElementById('prompt');
    if (el) el.classList.remove('tap');
  },
  /** a prompt used: its Action */
  fire(pr) {
    const k = pr.k, arg = (k.arg || '').trim();
    Sfx.play('click', 0.6);
    const testing = typeof Studio !== 'undefined' && Studio.on && Studio.testing;
    if (testing && (k.act === 'range' || k.act === 'lobby')) { UI.toast(`In the game this goes ${k.act === 'range' ? 'to the Shooting Range' : 'back to the Lobby'}.`); return; }
    if (G.state === 'match' && ['avatar', 'range', 'lobby', 'page'].includes(k.act)) { UI.toast('Not during a match.'); return; }
    switch (k.act) {
      case 'avatar': Lobby.avatarSite(); break;
      case 'range': if (G.state === 'lobby') Range.enter(); break;
      case 'lobby': if (G.state === 'range') Range.backToLobby(); break;
      case 'msg': if (arg) Chat.system(arg); break;
      case 'page': {
        const path = /^\/[a-z0-9/_-]{0,60}$/i.test(arg) ? arg : '/home';
        Input.unlock();
        const w = window.open(path, '_blank');
        if (!w) Chat.system('Your browser stopped the new tab: the page is at ' + location.origin + path);
        break;
      }
      case 'tp': this.teleport(arg); break;
    }
  },
  /** Teleport: you, on top of the part with that Name */
  teleport(name) {
    const p = G.player, boxes = (World.def && World.def.boxes) || [];
    const t = name ? boxes.find(b => typeof b[10] === 'string' && b[10] === name) : null;
    if (!t) { Chat.system(name ? `There's no part named "${name}" on this map to teleport to.` : 'This prompt\'s Teleport has no part Name yet.'); return; }
    const m = typeof partRot === 'function' ? partRot(Array.isArray(t[11]) ? t[11] : null) : null;
    const ey = m ? Math.abs(m[3]) * t[3] / 2 + Math.abs(m[4]) * t[4] / 2 + Math.abs(m[5]) * t[5] / 2 : t[4] / 2;
    p.pos.set(t[0], t[1] + ey + 0.05, t[2]);
    p.vel.set(0, 0, 0);
    Sfx.play('equip', 0.5);
  },

  // ---------------------------------------------------------------- the Map Studio's (studio.js, studioui.js)
  /** a new one of class c, its properties at their defaults (v: the part it goes in). A new GUI has a TextLabel in it
      (an empty one shows nothing) */
  make(c, v) {
    const S = INST_SCHEMA[c];
    if (!S) return null;
    const o = { i: instId(), c };
    for (const [k, , , d] of S.p) o[k] = Array.isArray(d) ? d.slice() : d;
    if (c === 'BillboardGui' && v) o.off = [0, Math.round((v[4] / 2 + o.sz[1] / 2 + 0.3) * 1000) / 1000, 0];
    if (c === 'ProximityPrompt' && v && v[10]) o.ot = String(v[10]).slice(0, 40);
    if (INST_GUIS.includes(c)) o.k = [this.make('TextLabel')];
    return o;
  },
  /** a part's objects */
  kids(v) { const p = v && v[12]; return p && Array.isArray(p.k) ? p.k : []; },
  /** one in part v by its path ([id] in the part, [id, id] in a GUI in it): { kid, gui (the GUI it's in, or null) } */
  find(v, path) {
    if (!path || !path.length) return null;
    const a = this.kids(v).find(x => x.i === path[0]);
    if (!a) return null;
    if (path.length === 1) return { kid: a, gui: null };
    const b = (a.k || []).find(x => x.i === path[1]);
    return b ? { kid: b, gui: a } : null;
  },
  /** part v (a copy) with the one at path changed by fn (its copy in, the new one out; null: taken out) */
  withKid(v, path, fn) {
    const list = JSON.parse(JSON.stringify(this.kids(v)));
    const at = list.findIndex(x => x.i === path[0]);
    if (at < 0) return v;
    if (path.length === 1) { const n = fn(list[at]); if (n) list[at] = n; else list.splice(at, 1); }
    else {
      const sub = list[at].k || [], j = sub.findIndex(x => x.i === path[1]);
      if (j < 0) return v;
      const n = fn(sub[j]);
      if (n) sub[j] = n; else sub.splice(j, 1);
      list[at].k = sub;
    }
    return sdWithProps(v, { k: list.length ? list : null });
  },
  /** part v (a copy) with o put in (gi: the GUI's id to put it in; none: the part) */
  withAdded(v, gi, o) {
    const list = JSON.parse(JSON.stringify(this.kids(v)));
    if (gi) {
      const g = list.find(x => x.i === gi);
      if (!g || (g.k || []).length >= INST_MAX) return null;
      (g.k = g.k || []).push(o);
    } else {
      if (list.length >= INST_MAX) return null;
      list.push(o);
    }
    return sdWithProps(v, { k: list });
  },
  /** what can go in a part ('part') or in one of these classes */
  canHold(inside) { return Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].in.includes(inside)); }
};
