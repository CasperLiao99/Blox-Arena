/* =====================================================================
   instances.js — Roblox Studio's objects inside a part (their ask,
   2026-12-18: "add BillboardGui and SurfaceGui or like proximityprompt any
   other like roblox studio so I can edit lobby or any other map"), and
   every UI object Roblox Studio has (their ask, 2026-12-21: "add every UI
   roblox studio have ... ZIndex, size with Scale and Offset", the
   TextLabel's and the Frame's properties as their screenshots). A part
   keeps them in its properties (its 13th entry's k: a list), so they move,
   copy, paste, undo, go to everyone editing and get published with it
   (studio.js); the map's ScreenGuis are kept in its StarterGui (an item of
   its own: studio.js sdIsUi). Each: { i: its id, c: its class, n: its
   Name, its properties (only those not at their default), k: what's in it }.
     SurfaceGui       drawn on one face of its part (Pixels Per Stud: how
                      big a pixel of it is; Light Influence 0: it glows)
     BillboardGui     over its part, turned to the camera (Size in studs)
     ScreenGui        on the player's screen (in the StarterGui)
     GUI objects      Frame, TextLabel, TextButton, TextBox, ImageLabel,
                      ImageButton, ScrollingFrame, CanvasGroup,
                      ViewportFrame, VideoFrame: in a GUI or in each other,
                      laid out as Roblox's (UDim2 Position and Size: Scale
                      of what they're in and Offset in pixels; AnchorPoint,
                      Rotation, ZIndex, Visible, ClipsDescendants...)
     UI modifiers     UICorner, UIStroke, UIGradient, UIPadding, UIScale,
                      UIListLayout, UIGridLayout, UITableLayout,
                      UIPageLayout, UIAspectRatioConstraint,
                      UISizeConstraint, UITextSizeConstraint, UIFlexItem
     ProximityPrompt  near its part, its key does its Action (the game's
                      own, or none: a script's, by its Triggered), shown on
                      the part as Roblox's is
     PointLight       a light at its part's middle, SpotLight a cone of it out
                      of one side, SurfaceLight off a whole side (lighting.js
                      draws them, the nearest 24)
     Part, Camera     (and Model, Folder, WorldModel): the 3D in a ViewportFrame
                      (their ask, 2026-12-22): view3d.js
     Lighting         the map's light (their ask, 2026-12-22), a service as the
                      StarterGui is: Sky, Atmosphere, Clouds and the screen
                      effects go in it (lighting.js, postfx.js)
     Script, LocalScript, ModuleScript, RemoteEvents, values, a
                      Sound, a ClickDetector (their ask, 2026-12-22: "add
                      LocalScript and Script and ModuleScript and other
                      Services like ServerScriptService ReplicatedStorage
                      ServerStorage"): in the services, the Workspace, a
                      Model, a part, a GUI... Run by rbx.js and the rest
                      (rbx_game.js), written in studiocode.js
   server.js checks them with this file's own code (between the SHARED
   marks) and schema (between the SCHEMA marks), read from here.
   ===================================================================== */
'use strict';

/*SHARED*/
const INST_MAX = 500;             // objects in one part, one GUI or one GUI object (its own, not deeper)
const INST_ALL = 2000;            // objects in one part (or the StarterGui), however deep
const INST_DEPTH = 12;            // how deep they go in each other
/** an Image (an ImageLabel's, a Texture's, a Decal's): one of the game's pictures by name, or one uploaded in the Map Studio by
    its id (server.js texup: 16 hex), as Roblox's asset ids */
const INST_IMG_BUILTIN = ['none', 'star', 'heart', 'cube', 'skull', 'arrow', 'check', 'cross', 'circle', 'square', 'gear', 'trophy', 'coin', 'play', 'home', 'user', 'lock', 'bolt', 'flag', 'crown'];
const INST_SCRIPTS = ['Script', 'LocalScript', 'ModuleScript'];
/** the schema made whole: each class's bases (b) put in, its own properties over them, the common ones (Tags, Attributes)
    on every class, "@gui" / "@obj" in its "in" made the class names of that kind (t), "@box" / "@keep" the lists of that name in $ */
function instExpand(S) {
  const B = S.$ || {};
  delete S.$;
  const put = (p, e) => { const i = p.findIndex(x => x[0] === e[0]); if (i >= 0) p[i] = e; else p.push(e); };
  for (const c of Object.keys(S)) {
    const s = S[c], p = [];
    for (const b of (s.b || []).concat('all')) for (const e of B[b] || []) put(p, e);
    for (const e of s.p || []) put(p, e);
    s.p = p;
  }
  const of = x => (x[0] !== '@' ? [x] : B[x] ? [].concat(...B[x].map(of)) : Object.keys(S).filter(c => S[c].t === x.slice(1)));
  for (const c of Object.keys(S)) S[c].in = [...new Set([].concat(...S[c].in.map(of)))];
  // (what goes in a part goes in a Part that's an object too: one in a ViewportFrame, in ReplicatedStorage; what goes in a Model or
  // a Folder of the Workspace ('grp') goes in one that's an object)
  if (S.Part) for (const c of Object.keys(S)) { const l = S[c].in; if (l.includes('part') && !l.includes('Part')) l.push('Part'); if (l.includes('grp')) for (const m of ['Model', 'Folder', 'rig']) if (!l.includes(m)) l.push(m); }
  return S;
}
const instNum = (v, o) => { const p = 10 ** o[2]; return Math.round((v < o[0] ? o[0] : v > o[1] ? o[1] : v) * p) / p; };
const instOff = v => Math.round(v < -1e5 ? -1e5 : v > 1e5 ? 1e5 : v);
const instTxt = (v, n) => v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, n);
/** a script's text (its Source): its tabs kept, its lines ended one way */
const instSrc = (v, n) => v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, n);
/** a sequence (Roblox's ColorSequence, NumberSequence): [[time 0-1, value]...], time 0 first and 1 last */
function instSeq(v, ok, def) {
  if (!Array.isArray(v) || v.length < 2 || v.length > 20) return def.map(x => x.slice());
  const out = [];
  for (const e of v) {
    if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'number' || !Number.isFinite(e[0])) return def.map(x => x.slice());
    const val = ok(e[1]);
    if (val === undefined) return def.map(x => x.slice());
    out.push([instNum(e[0], [0, 1, 3]), val]);
  }
  out.sort((a, b) => a[0] - b[0]);
  out[0][0] = 0; out[out.length - 1][0] = 1;
  return out;
}
/** one property as it's kept: v if it's good, else its default */
function instVal(v, ty, op, def) {
  switch (ty) {
    case 'num': return typeof v === 'number' && Number.isFinite(v) ? instNum(v, op) : def;
    case 'bool': return typeof v === 'boolean' ? v : v === 1 ? true : v === 0 ? false : def;
    case 'col': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def;
    case 'enum': return op.includes(v) ? v : def;
    case 'text': return typeof v === 'string' ? instTxt(v, op) : def;
    case 'src': return typeof v === 'string' ? instSrc(v, op) : def;
    case 'img': return typeof v === 'string' && (INST_IMG_BUILTIN.includes(v) || /^[a-f0-9]{16}$/.test(v)) ? v : def;
    // (another thing, by its id: a weld's Part0; '': none. One of a Rig's body: the Rig's id and which: 'k3f0a1/RightHand')
    case 'ref': return typeof v === 'string' && /^[a-z0-9]{0,32}(\/[a-z0-9]{1,32}){0,4}$/i.test(v) ? v : def;
    // (a Material: matlib.js's names. One it hasn't is drawn as Plastic)
    case 'mat': return typeof v === 'string' && /^[a-z]{1,20}$/i.test(v) ? v : def;
    case 'v2': case 'v3': {
      const n = ty === 'v2' ? 2 : 3;
      return Array.isArray(v) && v.length === n && v.every(x => typeof x === 'number' && Number.isFinite(x)) ? v.map(x => instNum(x, op)) : def.slice();
    }
    // (UDim2: X Scale, X Offset, Y Scale, Y Offset, the offsets whole pixels. One kept as two numbers, before 2026-12-21: its
    // Scales, no Offset)
    case 'u2': {
      if (!Array.isArray(v) || !v.every(x => typeof x === 'number' && Number.isFinite(x))) return def.slice();
      if (v.length === 2) return [instNum(v[0], op), 0, instNum(v[1], op), 0];
      return v.length === 4 ? [instNum(v[0], op), instOff(v[1]), instNum(v[2], op), instOff(v[3])] : def.slice();
    }
    case 'ud': return Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number' && Number.isFinite(x)) ? [instNum(v[0], op), instOff(v[1])] : def.slice();
    case 'tags': {
      if (!Array.isArray(v)) return def.slice();
      const out = [];
      for (const t of v) { if (typeof t !== 'string') continue; const s = instTxt(t, 50).trim(); if (s && !out.includes(s) && out.length < 20) out.push(s); }
      return out;
    }
    // (Attributes: a name each (letters, digits, _; not RBX...), a string, a number, true / false, a Color3 { c } or a Vector3 { v })
    case 'attrs': {
      const out = {};
      if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
      let n = 0;
      for (const [k, x] of Object.entries(v)) {
        if (n >= 32 || !/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(k) || /^RBX/i.test(k)) continue;
        let y;
        if (typeof x === 'string') y = instTxt(x, 200);
        else if (typeof x === 'number' && Number.isFinite(x)) y = x;
        else if (typeof x === 'boolean') y = x;
        else if (x && typeof x === 'object' && typeof x.c === 'string' && /^#[0-9a-f]{6}$/i.test(x.c)) y = { c: x.c.toLowerCase() };
        else if (x && typeof x === 'object' && Array.isArray(x.v) && x.v.length === 3 && x.v.every(q => typeof q === 'number' && Number.isFinite(q))) y = { v: x.v.slice() };
        else continue;
        out[k] = y; n++;
      }
      return out;
    }
    case 'cseq': return instSeq(v, c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : undefined), def);
    case 'nseq': return instSeq(v, x => (typeof x === 'number' && Number.isFinite(x) ? instNum(x, [0, 1, 3]) : undefined), def);
  }
  return def;
}
/* a body (their ask, 2026-12-23: "make the Rigs the same way as roblox studio like Motor6D and character as a model and primarypart is
   HumanoidRootPart you can check how should a character model look like and player's character and use Humanoid"): a Rig's and a player's, as
   Roblox's own R15 characters are (the ones Roblox Studio comes with): their parts, Motor6Ds and Attachments by the same names, in the same
   places, as big as the game draws its body (assets.js has the same fifteen). In studs, from between its feet; its front is -z, its left -x.
     RIG_PARTS   [name, size, its middle, whose colour it has (0 the skin, 1 the shirt, 2 the pants; -1: it isn't seen), CanCollide]
     RIG_JOINTS  [a Motor6D, its Part0, its Part1 (which it's in), where the two turn on each other]: in both there's an Attachment too, <its name>RigAttachment
     RIG_ATTS    a part's other Attachments: [name, from the part's middle, Orientation] */
const RIG_PARTS = [
  ['HumanoidRootPart', [2, 2, 1], [0, 3, 0], -1, true],
  ['LeftHand', [0.92, 0.38, 0.92], [-1.5, 2.19, 0], 0, false], ['LeftLowerArm', [0.96, 1.22, 0.96], [-1.5, 2.91, 0], 1, false], ['LeftUpperArm', [0.96, 1.44, 0.96], [-1.5, 3.28, 0], 1, false],
  ['RightHand', [0.92, 0.38, 0.92], [1.5, 2.19, 0], 0, false], ['RightLowerArm', [0.96, 1.22, 0.96], [1.5, 2.91, 0], 1, false], ['RightUpperArm', [0.96, 1.44, 0.96], [1.5, 3.28, 0], 1, false],
  ['UpperTorso', [1.96, 1.72, 0.98], [0, 3.14, 0], 1, true],
  ['LeftFoot', [0.96, 0.34, 1], [-0.5, 0.17, -0.02], 2, false], ['LeftLowerLeg', [0.96, 1.36, 0.96], [-0.5, 0.92, 0], 2, false], ['LeftUpperLeg', [0.96, 1.84, 0.96], [-0.5, 1.56, 0], 2, false],
  ['RightFoot', [0.96, 0.34, 1], [0.5, 0.17, -0.02], 2, false], ['RightLowerLeg', [0.96, 1.36, 0.96], [0.5, 0.92, 0], 2, false], ['RightUpperLeg', [0.96, 1.84, 0.96], [0.5, 1.56, 0], 2, false],
  ['LowerTorso', [2, 0.64, 1.02], [0, 2.22, 0], 1, true], ['Head', [1.2, 1.2, 1.2], [0, 4.62, 0], 0, true]
];
const RIG_JOINTS = [['Root', 'HumanoidRootPart', 'LowerTorso', [0, 2, 0]], ['Waist', 'LowerTorso', 'UpperTorso', [0, 2.4, 0]], ['Neck', 'UpperTorso', 'Head', [0, 4, 0]]];
for (const [s, x] of [['Left', -1], ['Right', 1]]) RIG_JOINTS.push([s + 'Shoulder', 'UpperTorso', s + 'UpperArm', [x * 1.5, 3.8, 0]], [s + 'Elbow', s + 'UpperArm', s + 'LowerArm', [x * 1.5, 3.04, 0]], [s + 'Wrist', s + 'LowerArm', s + 'Hand', [x * 1.5, 2.28, 0]],
  [s + 'Hip', 'LowerTorso', s + 'UpperLeg', [x * 0.5, 2, 0]], [s + 'Knee', s + 'UpperLeg', s + 'LowerLeg', [x * 0.5, 1.12, 0]], [s + 'Ankle', s + 'LowerLeg', s + 'Foot', [x * 0.5, 0.28, 0]]);
const RIG_ATTS = {
  HumanoidRootPart: [['RootAttachment', [0, 0, 0]]], LeftHand: [['LeftGripAttachment', [0, -0.05, 0], [-90, 0, 0]]], RightHand: [['RightGripAttachment', [0, -0.05, 0], [-90, 0, 0]]],
  LeftUpperArm: [['LeftShoulderAttachment', [0, 0.72, 0]]], RightUpperArm: [['RightShoulderAttachment', [0, 0.72, 0]]],
  UpperTorso: [['BodyFrontAttachment', [0, -0.2, -0.49]], ['BodyBackAttachment', [0, -0.2, 0.49]], ['LeftCollarAttachment', [-0.98, 0.86, 0]], ['RightCollarAttachment', [0.98, 0.86, 0]], ['NeckAttachment', [0, 0.86, 0]]],
  LeftFoot: [['LeftFootAttachment', [0, -0.17, 0]]], RightFoot: [['RightFootAttachment', [0, -0.17, 0]]],
  LowerTorso: [['WaistCenterAttachment', [0, -0.32, 0]], ['WaistFrontAttachment', [0, -0.32, -0.51]], ['WaistBackAttachment', [0, -0.32, 0.51]]],
  Head: [['FaceCenterAttachment', [0, 0, 0]], ['FaceFrontAttachment', [0, 0, -0.6]], ['HairAttachment', [0, 0.6, 0]], ['HatAttachment', [0, 0.6, 0]]]
};
const RIG_ROLE = {}, RIG_KINDS = { d: '#8f45d6', n: '#a3a2a5' };          // (each part's colour's place; what a DPS Rig and a Rig are where nothing says)
for (const p of RIG_PARTS) RIG_ROLE[p[0]] = p[3];
/** a BodyColors' colours: whose they are, the first the one it says */
const RIG_SKINS = { h: ['Head'], la: ['LeftUpperArm', 'LeftLowerArm', 'LeftHand'], ll: ['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot'], ra: ['RightUpperArm', 'RightLowerArm', 'RightHand'], rl: ['RightUpperLeg', 'RightLowerLeg', 'RightFoot'], tc: ['UpperTorso', 'LowerTorso'] };
/** the body as objects of the schema's (lengths in the game's units), the parts from its feet. Each one's id is its name: what's changed in a Rig's
    body, or put in it, is kept in the Rig's k under those (rigList) */
const RIG_BODY = (() => {
  const u = v => v.map(x => Math.round(x * 500) / 1000 || 0), mid = n => RIG_PARTS.find(p => p[0] === n)[2], on = (j, n) => u(j[3].map((x, i) => x - mid(n)[i]));
  const out = RIG_PARTS.map(([n, sz, m, z, cc]) => {
    const mine = RIG_JOINTS.filter(j => j[2] === n), k = mine.concat(RIG_JOINTS.filter(j => j[1] === n)).map(j => ({ i: j[0] + 'RigAttachment', c: 'Attachment', pos: on(j, n) }));
    for (const [a, p, o] of RIG_ATTS[n] || []) k.push(Object.assign({ i: a, c: 'Attachment', pos: u(p) }, o ? { ori: o } : {}));
    if (n === 'Head') k.push({ i: 'face', c: 'Decal' });
    for (const j of mine) k.push({ i: j[0], c: 'Motor6D', p0: j[1], p1: n, c0: on(j, j[1]), c1: on(j, n), mv: 0.1 });
    return { i: n, c: 'Part', pos: u(m), sz: u(sz), anc: false, cc, tr: z < 0 ? 1 : 0, k };
  });
  out.push({ i: 'Humanoid', c: 'Humanoid', k: [{ i: 'Animator', c: 'Animator' }] }, { i: 'BodyColors', c: 'BodyColors', n: 'Body Colors' });
  const name = l => { for (const o of l) { if (!o.n) o.n = o.i; if (o.k) name(o.k); } };
  name(out);
  return out;
})();
const RIG_OWN = new Map(RIG_BODY.map(o => [o.i, o]));
/** a Rig's three colours: its skin, shirt, pants */
const rigCols = v => (Array.isArray(v.c) && v.c.length === 3 ? v.c : [0, 1, 2].map(() => RIG_KINDS[v.rg || v.t] || RIG_KINDS.n));
/** all that's in a Rig, v as the map keeps it (or anybody's body: { c: its colours }): its body, each thing with what's been changed or put in it
    (v's k has those under their ids), less what's been taken out (rm: 'Head', 'Head/face'), then what was put in the Rig itself. feet: its parts'
    places from its feet; else in the world */
function rigList(v, feet) {
  const C = rigCols(v), some = k => (Array.isArray(k) ? k.filter(o => o && typeof o === 'object' && typeof o.i === 'string') : []), gone = new Set(Array.isArray(v.rm) ? v.rm : []), mine = some(v.k), out = [];
  const lay = (s, o, p) => {
    const q = Object.assign({}, s, o), own = some(o && o.k), k = [];
    q.n = s.n; q.c = s.c;
    for (const x of s.k || []) if (!gone.has(p + x.i)) k.push(lay(x, own.find(y => y.i === x.i), p + x.i + '/'));
    for (const y of own) if (!(s.k || []).some(x => x.i === y.i)) k.push(y);
    if (k.length) q.k = k; else delete q.k;
    return q;
  };
  for (const s of RIG_BODY) {
    if (gone.has(s.i) && s.i !== 'HumanoidRootPart' && s.i !== 'Humanoid') continue;
    const o = mine.find(x => x.i === s.i), q = lay(s, o, s.i + '/');
    if (s.c === 'Part') { q.pos = s.pos; q.sz = s.sz; q.ori = [0, 0, 0]; q.shp = 'block'; if (!(o && typeof o.col === 'string')) q.col = RIG_ROLE[s.i] < 0 ? '#a3a2a5' : C[RIG_ROLE[s.i]]; }
    out.push(q);
  }
  const bc = out.find(o => o.i === 'BodyColors');
  if (bc) for (const k of Object.keys(RIG_SKINS)) { const o = out.find(x => x.i === RIG_SKINS[k][0]); bc[k] = o ? o.col : C[RIG_ROLE[RIG_SKINS[k][0]]]; }
  // (a changed Motor6D: its part, and what hangs on that, somewhere else)
  const at = rigStand(out);
  for (const q of out) {
    const a = at.get(q.i);
    if (!a) continue;
    if (feet) { q.pos = a.slice(0, 3); q.ori = rigTurn(a[3]); continue; }
    const m = instRot([0, (v.yaw || 0) * 180 / Math.PI, 0]) || RIG_I, r = x => Math.round(x * 1000) / 1000 || 0;
    q.pos = [(v.x || 0) + m[0] * a[0] + m[2] * a[2], (v.y || 0) + a[1], (v.z || 0) + m[6] * a[0] + m[8] * a[2]].map(r); q.ori = rigTurn(rigMul(m, a[3]));
  }
  return out.concat(mine.filter(o => !RIG_OWN.has(o.i)));
}
const RIG_I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rigMul = (a, b) => [0, 3, 6].flatMap(r => [0, 1, 2].map(c => a[r] * b[c] + a[r + 1] * b[3 + c] + a[r + 2] * b[6 + c])), rigVec = (m, v) => [0, 3, 6].map(r => m[r] * v[0] + m[r + 1] * v[1] + m[r + 2] * v[2]);
/** nine numbers as an Orientation (instRot's way back) */
function rigTurn(m) {
  const D = 180 / Math.PI, r = x => Math.round(x * D * 100) / 100 || 0, s = -m[5];
  return Math.abs(s) > 0.99999 ? [r(Math.sign(s) * Math.PI / 2), r(Math.atan2(-m[6], m[0])), 0] : [r(Math.asin(s)), r(Math.atan2(m[2], m[8])), r(Math.atan2(m[3], m[4]))];
}
/** where each part of a body (rigList's) is as its Motor6Ds hold it, from its feet: its name: [x, y, z, its turn (nine numbers)] (Part1 = Part0 * C0 * C1:Inverse()).
    One that nothing holds: where it always is */
function rigStand(list) {
  const by = new Map(), J = [], at = new Map();
  for (const o of list) if (RIG_ROLE[o.i] !== undefined) { by.set(o.i, o); for (const k of o.k || []) if ((k.c === 'Motor6D' || k.c === 'Weld') && k.on !== false) J.push(k); }
  if (by.has('HumanoidRootPart')) at.set('HumanoidRootPart', [0, 1.5, 0, RIG_I]);
  for (let more = true; more;) {
    more = false;
    for (const k of J) {
      if (!at.has(k.p0) || !by.has(k.p1) || at.has(k.p1)) continue;
      const a = at.get(k.p0), r0 = instRot(k.r0), r1 = instRot(k.r1), t = r0 ? rigMul(a[3], r0) : a[3], i = r1 ? [0, 1, 2].flatMap(r => [r1[r], r1[3 + r], r1[6 + r]]) : null, m = i ? rigMul(t, i) : t;
      const p = rigVec(a[3], k.c0 || [0, 0, 0]), q = rigVec(m, k.c1 || [0, 0, 0]);
      at.set(k.p1, [0, 1, 2].map(x => Math.round((a[x] + p[x] - q[x]) * 1e5) / 1e5).concat([m]));
      more = true;
    }
  }
  at.off = [...by.keys()].filter(n => !at.has(n));
  for (const n of at.off) at.set(n, RIG_OWN.get(n).pos.concat([RIG_I]));
  return at;
}
/** how a Rig looks where its three colours don't say it, as a map is published with it: { l: { a part: its colour }, t: { a part: how see-through (1: it isn't
    there) }, f: its face's Transparency, j: { a part: its Motor6D's [C0's place, turn, C1's] }, h: [its Humanoid's DisplayDistanceType, HealthDisplayType] };
    null: as any other */
function rigLook(v) {
  if (!(v.k && v.k.length) && !(v.rm && v.rm.length)) return null;
  const list = rigList(v, true), C = rigCols(v), out = {}, put = (g, k, x) => { (out[g] = out[g] || {})[k] = x; }, eq = (a, b) => JSON.stringify(a || [0, 0, 0]) === JSON.stringify(b || [0, 0, 0]);
  for (const s of RIG_BODY) {
    if (s.c !== 'Part') continue;
    const o = list.find(x => x.i === s.i);
    if (RIG_ROLE[s.i] >= 0) { if (!o) put('t', s.i, 1); else { if (o.col !== C[RIG_ROLE[s.i]]) put('l', s.i, o.col); if (o.tr > 0) put('t', s.i, o.tr); } }
    for (const k of s.k) if (k.c === 'Motor6D') { const q = o && (o.k || []).find(x => x.i === k.i); if (q && q.on !== false && q.p0 === k.p0 && q.p1 === k.p1 && !(eq(q.c0, k.c0) && eq(q.r0, k.r0) && eq(q.c1, k.c1) && eq(q.r1, k.r1))) put('j', s.i, [q.c0, q.r0 || [0, 0, 0], q.c1, q.r1 || [0, 0, 0]]); }
    if (s.i === 'Head') { const q = o && (o.k || []).find(x => x.i === 'face'); if (!q || q.tr > 0 || (q.tex && q.tex !== 'none')) out.f = q && !(q.tex && q.tex !== 'none') ? q.tr : 1; }
  }
  const h = list.find(x => x.i === 'Humanoid');
  if (h && ((h.ddt && h.ddt !== 'v') || (h.hdt && h.hdt !== 'd'))) out.h = [h.ddt || 'v', h.hdt || 'd'];
  return Object.keys(out).length ? out : null;
}
/** what holds two parts to each other */
const instWelds = c => c === 'Weld' || c === 'WeldConstraint' || c === 'Motor6D';
/** has item v a weld that holds part of somebody's body (a sword in a Rig's hand)? The game of a map's scripts does that (rbx_map.js), so it has one then */
function instHeld(v) {
  const any = (l, rig, s) => (l || []).some(k => (instWelds(k.c) && (rig ? !(s && s.some(x => x.i === k.i)) : [k.p0, k.p1].some(p => typeof p === 'string' && p.includes('/')))) || any(k.k, rig, null));
  if (Array.isArray(v)) return !!v[12] && any(v[12].k, false);
  return !!v && !!v.rg && (v.k || []).some(o => { const s = RIG_OWN.get(o.i); return any(o.k, true, s && s.k); });
}
/** the checker for schema S: clean(o, inside, ids, pack, cnt) an object as it's kept (pack: only what's not its default, as
    it's stored; else every property, as it's drawn), null if it can't go there; list(list, inside, pack) a list of them */
function instCleanWith(S) {
  const holds = c => S[c] && (S[c].t === 'gui' || S[c].t === 'obj' || S[c].h === 1);
  const same = (a, b) => (a !== null && typeof a === 'object' ? JSON.stringify(a) === JSON.stringify(b) : a === b);
  function clean(o, inside, ids, pack, cnt, depth) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const s = S[o.c];
    if (!s || !s.in.includes(inside) || typeof o.i !== 'string' || !/^[a-z0-9]{1,32}$/i.test(o.i) || (ids && ids.has(o.i))) return null;
    if (cnt) { if (cnt.n >= INST_ALL) return null; cnt.n++; }
    if (ids) ids.add(o.i);
    const out = { i: o.i, c: o.c };
    if (typeof o.n === 'string') { const n = instTxt(o.n, 64).trim(); if (n) out.n = n; }
    for (const [k, ty, op, def] of s.p) {
      const d = Array.isArray(def) ? def.slice() : def && typeof def === 'object' ? {} : def, v = instVal(o[k], ty, op, d);
      if (!pack || !same(v, def)) out[k] = v;
    }
    if (holds(o.c) && Array.isArray(o.k) && (depth || 0) < INST_DEPTH) {
      const mine = new Set(), kids = o.k.slice(0, INST_MAX).map(x => clean(x, o.c, mine, pack, cnt, (depth || 0) + 1)).filter(Boolean);
      if (kids.length) out.k = kids;
    }
    return out;
  }
  function list(l, inside, pack) {
    const ids = new Set(), cnt = { n: 0 };
    return Array.isArray(l) ? l.slice(0, INST_MAX).map(x => clean(x, inside || 'part', ids, pack, cnt, 0)).filter(Boolean) : [];
  }
  /** a service (t: svc; u its key, what's in it goes "in" that): { u, its properties, k } */
  const svcs = {};
  for (const c of Object.keys(S)) if (S[c].t === 'svc') svcs[S[c].u] = c;
  function svc(v, pack) {
    const c = v && svcs[v.u];
    if (!c) return null;
    const out = { u: v.u };
    for (const [k, ty, op, def] of S[c].p) {
      const x = instVal(v[k], ty, op, Array.isArray(def) ? def.slice() : def && typeof def === 'object' ? {} : def);
      if (!pack || !same(x, def)) out[k] = x;
    }
    const kids = list(v.k, v.u, pack);
    if (kids.length) out.k = kids;
    return out;
  }
  /** item v (a copy) with one property of the object at path in it changed, null if it isn't there: a script's Source as it's typed
      (studiocode.js), so that nobody else's changes to the same service go */
  function set(v, path, key, val) {
    const n = JSON.parse(JSON.stringify(v));
    let l = Array.isArray(n) ? n[12] && n[12].k : n && n.k, o = null;
    for (const i of path) { o = (l || []).find(x => x.i === i); if (!o) return null; l = o.k; }
    const e = o && S[o.c] && S[o.c].p.find(p => p[0] === key);
    if (!e) return null;
    const x = instVal(val, e[1], e[2], e[3]);
    if (same(x, e[3])) delete o[key]; else o[key] = x;
    return n;
  }
  /** Rig v (a copy) with list (rigList's, changed) as what's in it, as the map keeps it: k only what isn't as the body has it by itself, and what's been
      put in it; rm which of the body's own are gone (not its HumanoidRootPart, nor its Humanoid); c its colours (all of the skin, the shirt or the
      pants one colour: that's it; a BodyColors that says another than it did: those parts') */
  function rig(v, list) {
    const n = Object.assign({}, v), is = rigList(v), L = Array.isArray(list) ? list : is, rm = [], k = [], cnt = { n: 0 }, now = new Map(), C = rigCols(v).slice(), hex = /^#[0-9a-f]{6}$/i;
    const get = i => L.find(o => o && o.i === i), bc = get('BodyColors'), bc0 = is.find(o => o.i === 'BodyColors');
    for (const p of RIG_PARTS) { const o = get(p[0]) || (p[3] < 0 ? is.find(x => x.i === p[0]) : null); if (o) now.set(p[0], Object.assign({}, o, { col: String(o.col).toLowerCase() })); }
    if (bc && bc0) for (const x of Object.keys(RIG_SKINS)) if (bc[x] !== bc0[x] && hex.test(bc[x])) for (const l of RIG_SKINS[x]) if (now.has(l)) now.get(l).col = bc[x].toLowerCase();
    for (const z of [0, 1, 2]) { const s = new Set(RIG_PARTS.filter(p => p[3] === z && now.has(p[0])).map(p => now.get(p[0]).col)), x = [...s][0]; if (s.size === 1 && hex.test(x)) C[z] = x.toLowerCase(); }
    const diff = (s, o, p) => {
      const ins = S[s.c].in[0], f = clean(Object.assign({}, o, { i: s.i, c: s.c, k: 0 }), ins, null, false), b = clean(Object.assign({}, s, { k: 0 }), ins, null, false), q = { i: s.i, c: s.c }, own = Array.isArray(o.k) ? o.k.filter(Boolean) : [];
      if (s.c === 'Part' && RIG_ROLE[s.i] >= 0) b.col = C[RIG_ROLE[s.i]];
      for (const [x] of S[s.c].p) if (!(s.c === 'BodyColors' && RIG_SKINS[x]) && !(s.c === 'Part' && (x === 'pos' || x === 'ori' || x === 'sz' || x === 'shp')) && !same(f[x], b[x])) q[x] = f[x];
      const l = [], ids = new Set();
      for (const x of s.k || []) { const y = own.find(z => z.i === x.i); ids.add(x.i); if (!y || y.c !== x.c) rm.push(p + x.i); else { const d = diff(x, y, p + x.i + '/'); if (d) l.push(d); } }
      if (holds(s.c)) for (const y of own) if (!ids.has(y.i) && l.length < INST_MAX) { const d = clean(y, s.c, ids, true, cnt, 1); if (d) l.push(d); }
      if (l.length) q.k = l;
      return Object.keys(q).length > 2 ? q : null;
    };
    // (one of its parts said to be somewhere else: all of it goes there with it, as when a part of a character's is moved. Its HumanoidRootPart turned: it faces that way)
    const far = RIG_PARTS.map(([p]) => [get(p), is.find(x => x.i === p)]).find(([a, b]) => a && b && Array.isArray(a.pos) && a.pos.some((x, i) => Math.abs(x - b.pos[i]) > 5e-4));
    if (far) ['x', 'y', 'z'].forEach((x, i) => { n[x] = Math.round((n[x] + far[0].pos[i] - far[1].pos[i]) * 1000) / 1000 || 0; });
    const r1 = get('HumanoidRootPart'), r0 = is.find(o => o.i === 'HumanoidRootPart');
    if (r1 && Array.isArray(r1.ori) && Number.isFinite(r1.ori[1]) && Math.abs(r1.ori[1] - r0.ori[1]) > 5e-3) n.yaw = Math.round(((r1.ori[1] + 540) % 360 - 180) * Math.PI / 180 * 1e4) / 1e4;
    for (const s of RIG_BODY) {
      const o = s.c === 'Part' ? now.get(s.i) : get(s.i) || (s.i === 'Humanoid' ? is.find(x => x.i === s.i) : null);
      if (!o || o.c !== s.c) { rm.push(s.i); continue; }
      const d = diff(s, o, s.i + '/');
      if (d) k.push(d);
    }
    const ids = new Set(RIG_OWN.keys());
    for (const o of L) if (o && !RIG_OWN.has(o.i) && k.length < INST_MAX) { const d = clean(o, 'grp', ids, true, cnt, 0); if (d) k.push(d); }
    if (C.every(x => x === (RIG_KINDS[v.rg || v.t] || RIG_KINDS.n))) delete n.c; else n.c = C;
    if (k.length) n.k = k; else delete n.k;
    if (rm.length) n.rm = rm; else delete n.rm;
    return n;
  }
  return { clean, list, svc, svcs, set, rig };
}
/** is there a script in these objects, however deep */
function instScripted(l) { return (l || []).some(o => INST_SCRIPTS.includes(o.c) || instScripted(o.k)); }
/** a text's fingerprint: which version of a script something's been typed on */
function instSum(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + '.' + s.length; }
/** two people have typed in the same script, o, at the same time: a has made that of it, b that: both. Each is one change, from the first letter
    that's different to the last; where they've changed the same words, b's (the later) stays */
function instMerge(o, a, b) {
  if (a === o || a === b) return b;
  if (b === o) return a;
  const cut = x => { const n = Math.min(o.length, x.length); let i = 0, j = 0; while (i < n && o[i] === x[i]) i++; while (j < n - i && o[o.length - 1 - j] === x[x.length - 1 - j]) j++; return [i, o.length - j, x.slice(i, x.length - j)]; };
  const [a0, a1, A] = cut(a), [b0, b1, B] = cut(b);
  if (a1 <= b0) return o.slice(0, a0) + A + o.slice(a1, b0) + B + o.slice(b1);
  if (b1 <= a0) return o.slice(0, b0) + B + o.slice(b1, a0) + A + o.slice(a1);
  return b;
}
/** Tags and Attributes of a thing that isn't an object of the schema's (a part, a Model, a Folder, a Rig), as they're kept: from's put in to, no
    key where there are none (a script's CollectionService and GetAttribute find them there, as Roblox's) */
function instMarks(from, to) {
  const t = instVal(from.tags, 'tags', 0, []), a = instVal(from.attrs, 'attrs', 0, {});
  if (t.length) to.tags = t; else delete to.tags;
  if (Object.keys(a).length) to.attrs = a; else delete to.attrs;
  return to;
}
/** what a map's scripts need of it that the game alone doesn't: null if it has none. items: its items (a Map by id); parts, cams, rigs:
    the ids of those published, in their order. { n, p: each part's Name and what it's in (0: none, the Workspace), g: its Models and
    Folders [id, item], c, r: the Cameras' and the rigs' [id, Name, what it's in, what's in it, its Tags and Attributes], s: its services,
    with what's in them }. all: scripts or not (a test in the Map Studio: its Explorer has everything there is, studiolive.js) */
function instTree(items, parts, cams, rigs, all) {
  const kidsOf = v => (Array.isArray(v) ? v[12] && v[12].k : v && v.k) || [];
  let any = !!all;
  // (a Rig with a part that nothing holds: it falls off, which is theirs to do too: rbx_game.js)
  if (!any) for (const v of items.values()) if (instScripted(kidsOf(v)) || instHeld(v) || (v && v.rg && (v.k || v.rm) && rigStand(rigList(v, true)).off.length)) { any = true; break; }
  if (!any) return null;
  const up = v => (Array.isArray(v) ? (v[12] && v[12].p) || 0 : v.p || 0), row = id => { const v = items.get(id), k = kidsOf(v), m = instMarks((Array.isArray(v) ? v[12] : v) || {}, {}), r = [id, (Array.isArray(v) ? v[10] : v.n) || 0, up(v)]; if (m.tags || m.attrs) r.push(k.length ? k : 0, m); else if (k.length) r.push(k); return r; };
  const t = { n: parts.map(id => items.get(id)[10] || 0), p: parts.map(id => up(items.get(id))), g: [], c: cams.map(row), r: rigs.map(row), s: [] };
  for (const [id, v] of items) { if (v && (v.g === 'm' || v.g === 'f')) t.g.push([id, v]); else if (v && typeof v.u === 'string' && v.u !== 'light' && v.u !== 'sgui') t.s.push(v); }
  return t;
}
/** a turn (Roblox's Orientation: degrees round x, y and z, y first, then x, then z) as its nine numbers, row by row; null: none */
function instRot(o) {
  if (!Array.isArray(o) || !(o[0] || o[1] || o[2])) return null;
  const R = Math.PI / 180, a = Math.cos(o[0] * R), b = Math.sin(o[0] * R), c = Math.cos(o[1] * R), d = Math.sin(o[1] * R), e = Math.cos(o[2] * R), f = Math.sin(o[2] * R);
  return [c * e + d * b * f, d * b * e - c * f, d * a, a * f, a * e, -b, c * b * f - d * e, d * f + c * b * e, c * a];
}
/** what's drawn where an Attachment is; does Attachment k show anything: Visible, or something in it that's drawn */
const INST_AT = ['ProximityPrompt', 'BillboardGui', 'PointLight', 'SpotLight', 'SurfaceLight'];
const instShows = k => !!k.vis || (k.k || []).some(x => (x.c === 'Attachment' ? instShows(x) : INST_AT.includes(x.c)));
/** the Attachments in these objects, not those in one another: straight there, or in a script, a Configuration, a Folder that's there
    (those go by what that's in: Roblox's) */
function instAtts(l, out) { out = out || []; for (const k of l || []) { if (k.c === 'Attachment') out.push(k); else if (k.k && (INST_SCRIPTS.includes(k.c) || k.c === 'Configuration' || k.c === 'Folder')) instAtts(k.k, out); } return out; }
/** a map's Attachments that are in no part (their ask, 2026-12-23: "the attachment should be able to be add in anywhere like roblox studio"),
    and the ProximityPrompts straight in a Model, for a game to draw: an Attachment goes by the nearest it's in of a part, an Attachment, a
    Model (its pivot: its PrimaryPart, or the middle of what's in it, turned as it's been), a Rig (its HumanoidRootPart); in none of them,
    by the world. Each as a part of no size that's there, with them in it: { b (as a map's boxes are), on (which of the map's parts, ids,
    it goes along with), rig (which of its rigs), of (its id), limb (the part of that one's body it's on: as big as that, and with all that's drawn of
    what's in it), own (the parts of the Model it's in: they don't hide its prompt) } */
function instLoose(items, ids, rigs) {
  const got = [], out = [], up = v => (Array.isArray(v) ? v[12] && v[12].p : v && v.p) || '', asks = l => (l || []).some(k => k.c === 'ProximityPrompt' || asks(k.k));
  const drawn = k => (k.c === 'Attachment' ? instShows(k) : INST_AT.includes(k.c) || k.c === 'SurfaceGui' || ((k.c === 'Decal' || k.c === 'Texture') && !!k.tex && k.tex !== 'none'));
  for (const [id, v] of items) {
    if (!v || Array.isArray(v) || !v.k || !(v.g || v.rg || v.u === 'ws')) continue;
    const own = v.rg ? v.k.filter(k => !RIG_OWN.has(k.i)) : v.k, at = instAtts(own).filter(instShows), pp = v.g === 'm' || v.rg ? own.filter(k => k.c === 'ProximityPrompt') : [];
    if (at.length || pp.length || (v.rg && own.length < v.k.length)) got.push([id, v, at, pp]);
  }
  if (!got.length) return out;
  const inG = new Map(), ix = new Map((ids || []).map((id, i) => [id, i])), I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (const [id, v] of items) { const p = up(v); if (p) { const l = inG.get(p); if (l) l.push(id); else inG.set(p, [id]); } }
  const parts = (id, l, n) => { for (const c of inG.get(id) || []) { const v = items.get(c); if (Array.isArray(v)) { if (!(v[12] && v[12].cn === 'Camera')) l.push([c, v]); } else if (v && (v.g || v.rg) && n < 64) parts(c, l, n + 1); } return l; };
  const box = (at, o, sz, k) => [at[0], at[1], at[2], sz[0], sz[1], sz[2], '#ffffff', 'smooth', false, null, '', o || 0, { k }];
  const pivot = id => {
    const g = items.get(id), l = parts(id, [], 0), own = l.map(([c]) => ix.get(c)).filter(i => i !== undefined), pp = g.pp && l.find(([c]) => c === g.pp);
    if (pp) return { at: pp[1], o: pp[1][11], on: ix.get(g.pp), own, sz: pp[1].slice(3, 6) };
    // (none: the middle of the box round its parts, along its own axes: studio.js pivotOf)
    const m = instRot(g.o) || I, lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0];
    for (const [, v] of l) {
      const r = instRot(v[11]) || I;
      for (let i = 0; i < 3; i++) {
        let c = 0, h = 0;
        for (let j = 0; j < 3; j++) { c += m[j * 3 + i] * v[j]; h += Math.abs(m[i] * r[j] + m[3 + i] * r[3 + j] + m[6 + i] * r[6 + j]) * v[3 + j] / 2; }
        lo[i] = Math.min(lo[i], c - h); hi[i] = Math.max(hi[i], c + h);
      }
    }
    const c = l.length ? lo.map((x, i) => (x + hi[i]) / 2) : [0, 0, 0];
    return { at: [0, 3, 6].map(j => m[j] * c[0] + m[j + 1] * c[1] + m[j + 2] * c[2]), o: g.o, own };
  };
  const base = id => { for (let i = id, n = 0; i && n < 64; i = up(items.get(i)), n++) { const g = items.get(i); if (!g || Array.isArray(g)) break; if (g.g === 'm') return pivot(i); if (g.rg) return { at: [g.x, g.y + 1.5, g.z], o: [0, g.yaw * 180 / Math.PI, 0], own: [] }; } return { at: [0, 0, 0], own: [] }; };
  for (const [id, v, at, pp] of got) {
    if (v.rg) {
      const o = [0, v.yaw * 180 / Math.PI, 0], rig = (rigs || []).indexOf(id), list = at.length + pp.length < v.k.length ? rigList(v) : [];
      if (at.length || pp.length) out.push({ b: box([v.x, v.y + 1.5, v.z], o, [1, 1, 0.5], at.concat(pp)), rig, of: id });
      // (in a part of its body: on that)
      for (const q of list) {
        const mine = RIG_ROLE[q.i] !== undefined && v.k.some(k => k.i === q.i && k.k) ? (q.k || []).filter(k => k.c !== 'Attachment' && drawn(k)).concat(instAtts(q.k).filter(instShows)) : [];
        if (mine.length) out.push({ b: box(q.pos, q.ori, q.sz, mine), rig, of: id, limb: q.i });
      }
      continue;
    }
    const b = base(v.u ? '' : id), put = (sz, k) => out.push(Object.assign({ b: box(b.at, b.o, sz, k) }, b.on !== undefined ? { on: b.on } : {}, b.own.length && asks(k) ? { own: b.own } : {}));
    if (at.length) put([0, 0, 0], at);
    // (one straight in a Model is at its PrimaryPart, as Roblox's: with none it doesn't show)
    if (pp.length && b.sz) put(b.sz, pp);
  }
  return out;
}
/*SHAREDEND*/

/* each class: t its kind (gui: holds GUI objects; obj: a GUI object; mod: a UI modifier; part: in a part; script, net, val), in: what it
   goes in ('part', 'grp' a Model, a Folder or a rig of the Workspace ('rig': only that), a service's u ('sgui' the StarterGui, 'light' Lighting), a class, "@gui"
   / "@obj" any of that kind, "@box" anywhere a script goes, "@keep" the storages, "@hold" those and a Model or a Folder), b: the bases it has, p: [key, type,
   options, default] (num, v2, v3: [min, max, decimal places]; u2 (UDim2), ud (UDim): its Scale's; text: its longest; enum:
   its values). Kept plain JSON between the marks: server.js reads it */
const INST_SCHEMA = instExpand(/*SCHEMA*/{
  "$": {
    "@box": ["part", "grp", "ws", "sgui", "@keep", "sss", "sps", "scs", "snd", "Attachment", "Configuration", "Humanoid", "@gui", "@obj", "@script"],
    "@keep": ["rstore", "sstore", "rfirst", "spack", "Folder"],
    "@hold": ["@keep", "grp"],
    "val": [["v", "text", 2000, ""]],
    "all": [["tags", "tags", 0, []], ["attrs", "attrs", 0, {}]],
    "gui": [["bg", "col", 0, "#151a24"], ["bt", "num", [0, 1, 2], 0], ["bc", "col", 0, "#1b2a35"], ["bm", "enum", ["o", "m", "i"], "o"], ["bs", "num", [0, 100, 0], 0],
      ["sio", "text", 40, ""], ["on", "bool", 0, true], ["z", "num", [-1000, 1000, 0], 1], ["lo", "num", [-99999, 99999, 0], 0],
      ["act", "bool", 0, false], ["clip", "bool", 0, false], ["ia", "bool", 0, true], ["al", "bool", 0, true], ["rlt", "text", 60, ""],
      ["nsd", "text", 40, ""], ["nsl", "text", 40, ""], ["nsr", "text", 40, ""], ["nsu", "text", 40, ""], ["sel", "bool", 0, false], ["sg", "bool", 0, false], ["so", "num", [-99999, 99999, 0], 0],
      ["ap", "v2", [0, 1, 3], [0, 0]], ["as", "enum", ["n", "x", "y", "xy"], "n"], ["pos", "u2", [-10, 10, 3], [0, 0, 0, 0]], ["rot", "num", [-360, 360, 2], 0],
      ["size", "u2", [-10, 10, 3], [1, 0, 1, 0]], ["sct", "enum", ["xy", "xx", "yy"], "xy"]],
    "txt": [["t", "text", 1000, "Label"], ["tc", "col", 0, "#ffffff"], ["f", "enum", ["fredoka", "montserrat", "inter", "arial", "garamond", "code", "cartoon"], "fredoka"], ["b", "bool", 0, true],
      ["it", "bool", 0, false], ["lh", "num", [0.1, 3, 2], 1], ["mvg", "num", [-1, 100000, 0], -1], ["rt", "bool", 0, false], ["tsz", "num", [1, 200, 0], 14],
      ["ts", "bool", 0, true], ["sc", "col", 0, "#000000"], ["st", "num", [0, 1, 2], 1], ["tt", "num", [0, 1, 2], 0], ["tr", "enum", ["n", "e", "w"], "n"],
      ["tw", "bool", 0, true], ["xa", "enum", ["c", "l", "r"], "c"], ["ya", "enum", ["c", "t", "b"], "c"]],
    "img": [["img", "img", 0, "none"],
      ["ic", "col", 0, "#ffffff"], ["itr", "num", [0, 1, 2], 0], ["stp", "enum", ["stretch", "fit", "crop", "tile", "slice"], "stretch"], ["tls", "u2", [0, 10, 3], [1, 0, 1, 0]],
      ["ssc", "num", [0.01, 100, 2], 1], ["rof", "v2", [0, 4096, 0], [0, 0]], ["rsz", "v2", [0, 4096, 0], [0, 0]], ["rsm", "enum", ["default", "pixelated"], "default"]],
    "btn": [["abc", "bool", 0, true], ["mod", "bool", 0, false], ["sld", "bool", 0, false], ["sel", "bool", 0, true], ["act", "bool", 0, true]],
    "lay": [["so", "enum", ["lo", "name"], "lo"], ["ha", "enum", ["l", "c", "r"], "l"], ["va", "enum", ["t", "c", "b"], "t"]]
  },
  "SurfaceGui": { "t": "gui", "in": ["part", "sgui", "@hold"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["li", "num", [0, 1, 2], 0], ["bri", "num", [0, 100, 2], 1], ["top", "bool", 0, false],
    ["sm", "enum", ["pps", "fixed"], "pps"], ["pps", "num", [1, 1000, 1], 50], ["cvs", "v2", [1, 4096, 0], [800, 600]], ["zib", "enum", ["sib", "glob"], "sib"], ["on", "bool", 0, true]] },
  "BillboardGui": { "t": "gui", "in": ["part", "Attachment", "sgui", "@hold"], "p": [["sz", "v2", [0.1, 60, 3], [4, 1.5]], ["off", "v3", [-60, 60, 3], [0, 2, 0]], ["top", "bool", 0, false], ["far", "num", [0, 2000, 1], 0],
    ["li", "num", [0, 1, 2], 0], ["bri", "num", [0, 100, 2], 1], ["clip", "bool", 0, true], ["zib", "enum", ["sib", "glob"], "sib"], ["on", "bool", 0, true]] },
  "ScreenGui": { "t": "gui", "in": ["sgui", "@hold"], "p": [["on", "bool", 0, true], ["dor", "num", [-999, 999, 0], 0], ["igi", "bool", 0, false], ["ros", "bool", 0, true],
    ["cds", "bool", 0, true], ["sin", "enum", ["core", "device", "none"], "core"], ["zib", "enum", ["sib", "glob"], "sib"]] },
  "Frame": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui"], "p": [] },
  "TextLabel": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui", "txt"], "p": [] },
  "TextButton": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui", "txt", "btn"], "p": [["t", "text", 1000, "Button"]] },
  "TextBox": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui", "txt"], "p": [["t", "text", 1000, ""], ["ph", "text", 200, ""], ["phc", "col", 0, "#b2b2b2"], ["ctf", "bool", 0, true],
    ["ml", "bool", 0, false], ["te", "bool", 0, true], ["sel", "bool", 0, true], ["act", "bool", 0, true]] },
  "ImageLabel": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui", "img"], "p": [] },
  "ImageButton": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui", "img", "btn"], "p": [["hi", "img", 0, "none"],
    ["pi", "img", 0, "none"]] },
  "ScrollingFrame": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui"], "p": [["clip", "bool", 0, true], ["sel", "bool", 0, true], ["act", "bool", 0, true],
    ["cvsz", "u2", [0, 100, 3], [0, 0, 2, 0]], ["cvp", "v2", [0, 100000, 0], [0, 0]], ["acs", "enum", ["n", "x", "y", "xy"], "n"], ["sdir", "enum", ["xy", "x", "y"], "xy"],
    ["se", "bool", 0, true], ["sbt", "num", [0, 100, 0], 12], ["sbc", "col", 0, "#000000"], ["sbtr", "num", [0, 1, 2], 0], ["vsp", "enum", ["r", "l"], "r"], ["eb", "enum", ["wl", "al", "nv"], "wl"]] },
  "CanvasGroup": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui"], "p": [["gc", "col", 0, "#ffffff"], ["gt", "num", [0, 1, 2], 0]] },
  "ViewportFrame": { "t": "obj", "in": ["@gui", "@obj", "@hold"], "b": ["gui"], "p": [["amb", "col", 0, "#c8c8c8"], ["lc", "col", 0, "#8c8c8c"], ["ld", "v3", [-1, 1, 3], [-1, -1, -1]],
    ["ic", "col", 0, "#ffffff"], ["itr", "num", [0, 1, 2], 0], ["cam", "ref", 0, ""]] },
  "Camera": { "t": "3d", "in": ["ViewportFrame", "WorldModel", "Model", "Folder"], "p": [["pos", "v3", [-5000, 5000, 3], [0, 0, 0]], ["ori", "v3", [-360, 360, 2], [0, 0, 0]], ["fov", "num", [1, 120, 1], 70]] },
  "Part": { "t": "3d", "h": 1, "in": ["ViewportFrame", "WorldModel", "Model", "Folder", "@keep"], "p": [["pos", "v3", [-5000, 5000, 3], [0, 0, 0]], ["ori", "v3", [-360, 360, 3], [0, 0, 0]], ["sz", "v3", [0.01, 1024, 3], [2, 0.5, 1]],
    ["shp", "enum", ["block", "ball", "cyl", "+z", "-z", "+x", "-x", "cw"], "block"], ["col", "col", 0, "#a3a2a5"], ["mat", "mat", 0, "stud"], ["tr", "num", [0, 1, 3], 0], ["rf", "num", [0, 1, 3], 0], ["cs", "bool", 0, true],
    ["anc", "bool", 0, true], ["cc", "bool", 0, true], ["lk", "bool", 0, false]] },
  "Model": { "t": "3d", "h": 1, "in": ["ViewportFrame", "WorldModel", "Model", "Folder", "@keep"], "p": [["pp", "ref", 0, ""], ["sc", "num", [0.001, 1000, 3], 1], ["ori", "v3", [-360, 360, 2], [0, 0, 0]]] },
  "Folder": { "t": "3d", "h": 1, "in": ["ViewportFrame", "WorldModel", "Model", "Folder", "@keep", "sss", "sps", "scs", "snd", "@script", "Configuration"], "p": [] },
  "WorldModel": { "t": "3d", "h": 1, "in": ["ViewportFrame"], "p": [] },
  "VideoFrame": { "t": "obj", "in": ["@gui", "@obj"], "b": ["gui"], "p": [["vid", "text", 200, ""], ["lp", "bool", 0, false], ["pl", "bool", 0, false], ["vol", "num", [0, 10, 2], 1]] },
  "UICorner": { "t": "mod", "in": ["@obj"], "p": [["cr", "ud", [0, 1, 3], [0, 8]]] },
  "UIStroke": { "t": "mod", "in": ["@obj"], "p": [["asm", "enum", ["ctx", "border"], "ctx"], ["col", "col", 0, "#000000"], ["lj", "enum", ["round", "bevel", "miter"], "round"],
    ["th", "num", [0, 100, 1], 1], ["tr", "num", [0, 1, 2], 0], ["on", "bool", 0, true]] },
  "UIGradient": { "t": "mod", "in": ["@obj"], "p": [["cs", "cseq", 0, [[0, "#ffffff"], [1, "#ffffff"]]], ["off", "v2", [-1, 1, 3], [0, 0]], ["rot", "num", [-360, 360, 2], 0],
    ["ns", "nseq", 0, [[0, 0], [1, 0]]], ["on", "bool", 0, true]] },
  "UIPadding": { "t": "mod", "in": ["@gui", "@obj"], "p": [["pb", "ud", [-1, 1, 3], [0, 0]], ["pl", "ud", [-1, 1, 3], [0, 0]], ["pr", "ud", [-1, 1, 3], [0, 0]], ["pt", "ud", [-1, 1, 3], [0, 0]]] },
  "UIScale": { "t": "mod", "in": ["@gui", "@obj"], "p": [["s", "num", [0, 100, 3], 1]] },
  "UIListLayout": { "t": "mod", "in": ["@gui", "@obj"], "b": ["lay"], "p": [["fd", "enum", ["v", "h"], "v"], ["pad", "ud", [-1, 1, 3], [0, 0]], ["wr", "bool", 0, false],
    ["hf", "enum", ["n", "fill", "sa", "sb", "se"], "n"], ["vf", "enum", ["n", "fill", "sa", "sb", "se"], "n"], ["ila", "enum", ["auto", "start", "center", "end", "stretch"], "auto"]] },
  "UIGridLayout": { "t": "mod", "in": ["@gui", "@obj"], "b": ["lay"], "p": [["cs", "u2", [0, 10, 3], [0, 100, 0, 100]], ["cp", "u2", [0, 10, 3], [0, 5, 0, 5]], ["fd", "enum", ["h", "v"], "h"],
    ["mc", "num", [0, 1000, 0], 0], ["sco", "enum", ["tl", "tr", "bl", "br"], "tl"]] },
  "UITableLayout": { "t": "mod", "in": ["@gui", "@obj"], "b": ["lay"], "p": [["fd", "enum", ["v", "h"], "v"], ["fec", "bool", 0, false], ["fer", "bool", 0, false], ["ma", "enum", ["row", "col"], "row"],
    ["pad", "u2", [0, 10, 3], [0, 0, 0, 0]]] },
  "UIPageLayout": { "t": "mod", "in": ["@gui", "@obj"], "b": ["lay"], "p": [["ha", "enum", ["l", "c", "r"], "c"], ["va", "enum", ["t", "c", "b"], "c"], ["fd", "enum", ["h", "v"], "h"],
    ["pad", "ud", [-1, 1, 3], [0, 0]], ["anim", "bool", 0, true], ["circ", "bool", 0, false], ["ed", "enum", ["out", "in", "inout"], "out"],
    ["es", "enum", ["quad", "linear", "sine", "back", "quart", "quint", "bounce", "elastic", "exponential", "circular", "cubic"], "quad"], ["tt", "num", [0, 10, 2], 1],
    ["gie", "bool", 0, true], ["swe", "bool", 0, true], ["tie", "bool", 0, true]] },
  "UIAspectRatioConstraint": { "t": "mod", "in": ["@obj"], "p": [["ar", "num", [0.001, 1000, 3], 1], ["at", "enum", ["fit", "scale"], "fit"], ["da", "enum", ["w", "h"], "w"]] },
  "UISizeConstraint": { "t": "mod", "in": ["@obj"], "p": [["mx", "v2", [0, 100000, 0], [100000, 100000]], ["mn", "v2", [0, 100000, 0], [0, 0]]] },
  "UITextSizeConstraint": { "t": "mod", "in": ["@obj"], "p": [["mx", "num", [1, 200, 0], 100], ["mn", "num", [1, 200, 0], 1]] },
  "UIFlexItem": { "t": "mod", "in": ["@obj"], "p": [["fm", "enum", ["n", "grow", "shrink", "fill", "custom"], "n"], ["gr", "num", [0, 100, 2], 0], ["sr", "num", [0, 100, 2], 0],
    ["ila", "enum", ["auto", "start", "center", "end", "stretch"], "auto"]] },
  "ProximityPrompt": { "t": "part", "in": ["part", "Attachment", "@hold"], "p": [["at", "text", 40, "Interact"], ["ot", "text", 40, ""], ["act", "enum", ["none", "avatar", "range", "lobby", "tp", "msg", "page"], "none"], ["arg", "text", 120, ""],
    ["trig", "enum", ["key", "touch"], "key"], ["kc", "enum", ["E", "F", "R", "Q", "G", "T", "X", "Z", "C", "V", "B", "H", "J", "K", "L", "Y", "U", "I", "O", "P", "N", "M", "use"], "E"], ["hold", "num", [0, 10, 2], 0], ["dist", "num", [0.5, 60, 2], 5],
    ["rlos", "bool", 0, true], ["exc", "enum", ["one", "glob", "always"], "one"], ["cp", "bool", 0, true], ["sty", "enum", ["default", "custom"], "default"], ["uo", "v2", [-500, 500, 0], [0, 0]], ["on", "bool", 0, true]] },
  "Texture": { "t": "part", "in": ["part"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["tex", "img", 0, "none"], ["col", "col", 0, "#ffffff"], ["tr", "num", [0, 1, 2], 0],
    ["ou", "num", [-10000, 10000, 3], 0], ["ov", "num", [-10000, 10000, 3], 0], ["su", "num", [0.01, 10000, 3], 2], ["sv", "num", [0.01, 10000, 3], 2], ["z", "num", [-1000, 1000, 0], 1]] },
  "Decal": { "t": "part", "in": ["part"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["tex", "img", 0, "none"], ["col", "col", 0, "#ffffff"], ["tr", "num", [0, 1, 2], 0], ["z", "num", [-1000, 1000, 0], 1]] },
  "PointLight": { "t": "part", "in": ["part", "Attachment"], "p": [["col", "col", 0, "#fff1d6"], ["br", "num", [0, 100, 2], 1], ["rg", "num", [0, 60, 2], 8], ["sh", "bool", 0, false], ["on", "bool", 0, true]] },
  "SpotLight": { "t": "part", "in": ["part", "Attachment"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["an", "num", [0, 180, 1], 90], ["col", "col", 0, "#ffffff"], ["br", "num", [0, 100, 2], 1], ["rg", "num", [0, 60, 2], 8], ["sh", "bool", 0, false], ["on", "bool", 0, true]] },
  "SurfaceLight": { "t": "part", "in": ["part", "Attachment"], "p": [["face", "enum", ["F", "B", "R", "L", "T", "U"], "F"], ["an", "num", [0, 180, 1], 90], ["col", "col", 0, "#ffffff"], ["br", "num", [0, 100, 2], 1], ["rg", "num", [0, 60, 2], 8], ["sh", "bool", 0, false], ["on", "bool", 0, true]] },
  "Weld": { "t": "weld", "in": ["part"], "p": [["p0", "ref", 0, ""], ["p1", "ref", 0, ""], ["c0", "v3", [-5000, 5000, 3], [0, 0, 0]], ["r0", "v3", [-360, 360, 2], [0, 0, 0]],
    ["c1", "v3", [-5000, 5000, 3], [0, 0, 0]], ["r1", "v3", [-360, 360, 2], [0, 0, 0]], ["on", "bool", 0, true]] },
  "WeldConstraint": { "t": "weld", "in": ["part"], "p": [["p0", "ref", 0, ""], ["p1", "ref", 0, ""], ["on", "bool", 0, true]] },
  "Motor6D": { "t": "weld", "in": ["part"], "p": [["p0", "ref", 0, ""], ["p1", "ref", 0, ""], ["c0", "v3", [-5000, 5000, 3], [0, 0, 0]], ["r0", "v3", [-360, 360, 2], [0, 0, 0]],
    ["c1", "v3", [-5000, 5000, 3], [0, 0, 0]], ["r1", "v3", [-360, 360, 2], [0, 0, 0]], ["da", "num", [-1000, 1000, 4], 0], ["mv", "num", [0, 1000, 4], 0], ["on", "bool", 0, true]] },
  "Humanoid": { "t": "rig", "h": 1, "in": ["rig"], "p": [["ws", "num", [0, 1000, 3], 16], ["jh", "num", [0, 1000, 3], 7.2], ["jp", "num", [0, 1000, 3], 50], ["ujp", "bool", 0, false], ["hh", "num", [0, 100, 3], 2], ["ar", "bool", 0, true], ["rn", "bool", 0, true],
    ["ddt", "enum", ["v", "s", "n"], "v"], ["hdt", "enum", ["d", "on", "off"], "d"]] },
  "Animator": { "t": "rig", "in": ["Humanoid"], "p": [] },
  "BodyColors": { "t": "rig", "in": ["rig"], "p": [["h", "col", 0, "#a3a2a5"], ["la", "col", 0, "#a3a2a5"], ["ll", "col", 0, "#a3a2a5"], ["ra", "col", 0, "#a3a2a5"], ["rl", "col", 0, "#a3a2a5"], ["tc", "col", 0, "#a3a2a5"]] },
  "StarterGui": { "t": "svc", "u": "sgui", "in": [], "h": 1, "p": [] },
  "Lighting": { "t": "svc", "u": "light", "in": [], "h": 1, "p": [["am", "col", 0, "#464646"], ["br", "num", [0, 10, 3], 3], ["cb", "col", 0, "#000000"], ["ct", "col", 0, "#000000"], ["ed", "num", [0, 1, 3], 1], ["es", "num", [0, 1, 3], 1],
    ["gs", "bool", 0, true], ["lam", "enum", ["leg", "real"], "leg"], ["ls", "enum", ["r", "s"], "r"], ["oa", "col", 0, "#464646"], ["pq", "bool", 0, true], ["ss", "num", [0, 1, 3], 0.2], ["ao", "num", [0, 4, 3], 1],
    ["ti", "num", [0, 24, 4], 14.5], ["la", "num", [-360, 360, 3], 0], ["ex", "num", [-5, 5, 3], 0], ["fc", "col", 0, "#c0c0c0"], ["fe", "num", [0, 1000000, 2], 100000], ["fs", "num", [0, 1000000, 2], 0]] },
  "Sky": { "t": "light", "in": ["light"], "p": [["cb", "bool", 0, true], ["ma", "num", [0, 60, 2], 11], ["mt", "img", 0, "none"], ["bk", "img", 0, "none"], ["dn", "img", 0, "none"], ["ft", "img", 0, "none"], ["lf", "img", 0, "none"], ["rt", "img", 0, "none"], ["up", "img", 0, "none"],
    ["so", "v3", [-360, 360, 2], [0, 0, 0]], ["sc", "num", [0, 5000, 0], 3000], ["sa", "num", [0, 60, 2], 21], ["st", "img", 0, "none"]] },
  "Atmosphere": { "t": "light", "in": ["light"], "p": [["de", "num", [0, 1, 3], 0.395], ["of", "num", [0, 1, 3], 0], ["sd", "num", [0, 100000, 1], 0], ["col", "col", 0, "#c7aa6b"], ["dc", "col", 0, "#5c3c0d"], ["gl", "num", [0, 10, 3], 0], ["hz", "num", [0, 10, 3], 0]] },
  "Clouds": { "t": "light", "in": ["light"], "p": [["col", "col", 0, "#ffffff"], ["cv", "num", [0, 1, 3], 0.5], ["de", "num", [0, 1, 3], 0.7], ["on", "bool", 0, true]] },
  "BloomEffect": { "t": "light", "in": ["light"], "p": [["in", "num", [0, 10, 3], 0.4], ["sz", "num", [0, 56, 1], 24], ["th", "num", [0, 4, 3], 0.95], ["on", "bool", 0, true]] },
  "BlurEffect": { "t": "light", "in": ["light"], "p": [["sz", "num", [0, 56, 1], 24], ["on", "bool", 0, true]] },
  "ColorCorrectionEffect": { "t": "light", "in": ["light"], "p": [["bri", "num", [-1, 1, 3], 0], ["con", "num", [-1, 1, 3], 0], ["sat", "num", [-1, 1, 3], 0], ["tc", "col", 0, "#ffffff"], ["on", "bool", 0, true]] },
  "ColorGradingEffect": { "t": "light", "in": ["light"], "p": [["tp", "enum", ["def", "ret"], "def"], ["on", "bool", 0, true]] },
  "DepthOfFieldEffect": { "t": "light", "in": ["light"], "p": [["fi", "num", [0, 1, 3], 0.75], ["fd", "num", [0, 200, 2], 0.05], ["ir", "num", [0, 50, 2], 10], ["ni", "num", [0, 1, 3], 0.75], ["on", "bool", 0, true]] },
  "SunRaysEffect": { "t": "light", "in": ["light"], "p": [["in", "num", [0, 1, 3], 0.25], ["sp", "num", [0, 1, 3], 1], ["on", "bool", 0, true]] },
  "Attachment": { "t": "part", "in": ["@box"], "h": 1, "p": [["pos", "v3", [-2000, 2000, 3], [0, 0, 0]], ["ori", "v3", [-360, 360, 2], [0, 0, 0]], ["vis", "bool", 0, false]] },
  "ClickDetector": { "t": "part", "in": ["part", "@hold"], "p": [["mad", "num", [0, 1000, 2], 32]] },
  "Sound": { "t": "part", "in": ["@box"], "p": [["sid", "enum", ["none", "click", "hover", "pad", "count", "tick", "chat", "hit", "headshot", "kill", "hurt", "die", "jump", "airjump", "land", "slide", "equip", "empty", "throw", "pin", "bounce", "boom", "flash",
    "ak", "shotgun", "sniper", "rpg", "bow", "dagger", "g17", "mp", "revolver", "fist", "knife", "magout", "magin", "rack", "pump", "shell", "thunk", "punchHit", "slashHit"], "none"], ["vol", "num", [0, 10, 2], 0.5], ["pl", "bool", 0, false]] },
  "Script": { "t": "script", "h": 1, "in": ["@box"], "p": [["on", "bool", 0, true], ["rc", "enum", ["leg", "srv", "cli"], "leg"], ["src", "src", 200000, ""]] },
  "LocalScript": { "t": "script", "h": 1, "in": ["@box"], "p": [["on", "bool", 0, true], ["src", "src", 200000, ""]] },
  "ModuleScript": { "t": "script", "h": 1, "in": ["@box"], "p": [["src", "src", 200000, ""]] },
  "RemoteEvent": { "t": "net", "in": ["@box"], "p": [] },
  "UnreliableRemoteEvent": { "t": "net", "in": ["@box"], "p": [] },
  "RemoteFunction": { "t": "net", "in": ["@box"], "p": [] },
  "BindableEvent": { "t": "net", "in": ["@box"], "p": [] },
  "BindableFunction": { "t": "net", "in": ["@box"], "p": [] },
  "Configuration": { "t": "val", "h": 1, "in": ["@box"], "p": [] },
  "StringValue": { "t": "val", "in": ["@box"], "b": ["val"], "p": [] },
  "NumberValue": { "t": "val", "in": ["@box"], "p": [["v", "num", [-1000000000000, 1000000000000, 6], 0]] },
  "IntValue": { "t": "val", "in": ["@box"], "p": [["v", "num", [-9000000000000000, 9000000000000000, 0], 0]] },
  "BoolValue": { "t": "val", "in": ["@box"], "p": [["v", "bool", 0, false]] },
  "Color3Value": { "t": "val", "in": ["@box"], "p": [["v", "col", 0, "#000000"]] },
  "Vector3Value": { "t": "val", "in": ["@box"], "p": [["v", "v3", [-1000000, 1000000, 4], [0, 0, 0]]] },
  "ObjectValue": { "t": "val", "in": ["@box"], "p": [["v", "ref", 0, ""]] },
  "Workspace": { "t": "svc", "u": "ws", "in": [], "h": 1, "p": [["gv", "num", [0, 1000, 2], 196.2]] },
  "ReplicatedFirst": { "t": "svc", "u": "rfirst", "in": [], "h": 1, "p": [] },
  "ReplicatedStorage": { "t": "svc", "u": "rstore", "in": [], "h": 1, "p": [] },
  "ServerScriptService": { "t": "svc", "u": "sss", "in": [], "h": 1, "p": [] },
  "ServerStorage": { "t": "svc", "u": "sstore", "in": [], "h": 1, "p": [] },
  "StarterPack": { "t": "svc", "u": "spack", "in": [], "h": 1, "p": [] },
  "StarterPlayer": { "t": "svc", "u": "splayer", "in": [], "p": [["ws", "num", [0, 200, 2], 16], ["jh", "num", [0, 200, 2], 7.2]] },
  "StarterPlayerScripts": { "t": "svc", "u": "sps", "in": [], "h": 1, "p": [] },
  "StarterCharacterScripts": { "t": "svc", "u": "scs", "in": [], "h": 1, "p": [] },
  "SoundService": { "t": "svc", "u": "snd", "in": [], "h": 1, "p": [] }
}/*END*/);
const INST_K = instCleanWith(INST_SCHEMA);
// (what a map's Lighting is where it doesn't say: lighting.js)
for (const [k, , , def] of INST_SCHEMA.Lighting.p) LIT_NEW[k] = def;
const INST_LIT = { PointLight: 0, SpotLight: 1, SurfaceLight: 2 };      // the lights, as lighting.js counts them
const INST_PPU = 100;             // a GUI's canvas pixels a unit (two studs; fewer on a big one)
const INST_STUD = 2;              // studs a unit (studio.js SD_STUD)
const INST_FONTS = { fredoka: 'Fredoka, Inter, sans-serif', montserrat: 'Montserrat, Inter, sans-serif', inter: 'Inter, sans-serif', arial: 'Arial, Helvetica, sans-serif',
  garamond: 'Garamond, Georgia, "Times New Roman", serif', code: 'Consolas, "Courier New", monospace', cartoon: '"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive' };
const INST_GUIS = Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].t === 'gui');
const INST_OBJS = Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].t === 'obj');
const INST_MODS = Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].t === 'mod');
const INST_TEXTS = ['TextLabel', 'TextButton', 'TextBox'];
const INST_IMGS = ['ImageLabel', 'ImageButton'];
const INST_LAYOUTS = ['UIListLayout', 'UIGridLayout', 'UITableLayout', 'UIPageLayout'];
/** what an object holds: a GUI, a GUI object */
const instHolds = c => !!INST_SCHEMA[c] && (INST_SCHEMA[c].t === 'gui' || INST_SCHEMA[c].t === 'obj' || INST_SCHEMA[c].h === 1);
/** the game's own pictures for an ImageLabel's Image (there's no upload: Roblox's are asset ids), 24 x 24 */
const INST_IMAGES = {
  star: 'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z',
  heart: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z',
  cube: 'M12 2 3 7v10l9 5 9-5V7zm0 2.3L18.7 8 12 11.7 5.3 8zM5 9.7l6 3.3v6.7l-6-3.3zm8 10V13l6-3.3v6.7z',
  skull: 'M12 2a9 9 0 0 0-9 9c0 3 1.5 5.2 4 6.4V21h3v-2h1v2h2v-2h1v2h3v-3.6c2.5-1.2 4-3.4 4-6.4a9 9 0 0 0-9-9zm-3.5 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  arrow: 'M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
  cross: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  circle: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z',
  square: 'M3 3h18v18H3z',
  gear: 'M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  trophy: 'M6 3h12v2h3v3a5 5 0 0 1-5 5h-.3A6 6 0 0 1 13 15.9V19h4v2H7v-2h4v-3.1A6 6 0 0 1 8.3 13H8a5 5 0 0 1-5-5V5h3zm0 4H5v1a3 3 0 0 0 1.3 2.5zm12 0v3.5A3 3 0 0 0 19 8V7z',
  coin: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm-1 2h2v1.1a3 3 0 0 1 2 2.4h-2a1 1 0 0 0-2 .5c0 .5.4.8 1.2 1l.9.2c1.8.4 2.9 1.3 2.9 2.8a3 3 0 0 1-2 2.8V17h-2v-1.1A3 3 0 0 1 9 13.4h2a1 1 0 0 0 2-.4c0-.5-.4-.8-1.3-1l-.9-.2C9.1 11.4 8.1 10.5 8.1 9a2.9 2.9 0 0 1 2-2.8z',
  play: 'M7 4v16l13-8z',
  home: 'M12 3 2 11h3v9h5v-6h4v6h5v-9h3z',
  user: 'M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 12c5 0 9 2.5 9 6v2H3v-2c0-3.5 4-6 9-6z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6z',
  flag: 'M5 2h2v20H5zm3 1h11l-2.5 4.5L19 12H8z',
  crown: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z'
};
/* how the Studio shows them: the icon (studioui.js SDU_ICONS), what it's for, each property's label (Roblox's name for it: scripts go by it,
   rbx_map.js), its group (Roblox's Data, Appearance, Text, Image, Behavior, Localization, Selection, Transform...), a tip, an enum's names.
   INST_LBL: the GUI objects' shared ones (a class's own over them). Between the marks: read by the server's scripts too (rbx_worker.js) */
/*LABELS*/
const INST_IMG_NAMES = INST_IMG_BUILTIN.slice(1);
const INST_ENUM = {
  img: [['none', 'None']].concat(INST_IMG_NAMES.map(k => [k, k[0].toUpperCase() + k.slice(1)])),
  al3: [['l', 'Left'], ['c', 'Center'], ['r', 'Right']], va3: [['t', 'Top'], ['c', 'Center'], ['b', 'Bottom']],
  auto: [['n', 'None'], ['x', 'X'], ['y', 'Y'], ['xy', 'XY']], so: [['lo', 'LayoutOrder'], ['name', 'Name']],
  flex: [['n', 'None'], ['fill', 'Fill'], ['sa', 'SpaceAround'], ['sb', 'SpaceBetween'], ['se', 'SpaceEvenly']],
  ila: [['auto', 'Automatic'], ['start', 'Start'], ['center', 'Center'], ['end', 'End'], ['stretch', 'Stretch']],
  zib: [['sib', 'Sibling'], ['glob', 'Global']]
};
const INST_LBL = {
  bg: ['BackgroundColor3', 'Appearance'], bt: ['BackgroundTransparency', 'Appearance', '1: no background'], bc: ['BorderColor3', 'Appearance'],
  bm: ['BorderMode', 'Appearance', 'Where the border goes: round the outside, on the edge, or inside', [['o', 'Outline'], ['m', 'Middle'], ['i', 'Inset']]],
  bs: ['BorderSizePixel', 'Appearance', 'How thick the border is, in pixels (0: none)'], sio: ['SelectionImageObject', 'Appearance', 'What shows round it when a controller selects it (an object\'s Name)'],
  on: ['Visible', 'Appearance'], z: ['ZIndex', 'Appearance', 'Higher is drawn over lower, among what\'s in the same GUI object'],
  lo: ['LayoutOrder', 'Data', 'Its place in a UIListLayout, a UIGridLayout... (lower first)'],
  act: ['Active', 'Behavior'], clip: ['ClipsDescendants', 'Behavior', 'What\'s in it is cut off at its edges'], ia: ['Interactable', 'Behavior'],
  al: ['AutoLocalize', 'Localization'], rlt: ['RootLocalizationTable', 'Localization'],
  nsd: ['NextSelectionDown', 'Selection'], nsl: ['NextSelectionLeft', 'Selection'], nsr: ['NextSelectionRight', 'Selection'], nsu: ['NextSelectionUp', 'Selection'],
  sel: ['Selectable', 'Selection'], sg: ['SelectionGroup', 'Selection'], so: ['SelectionOrder', 'Selection'],
  ap: ['AnchorPoint', 'Transform', 'The point of it that Position puts (0, 0: its top left; 0.5, 0.5: its middle)'],
  as: ['AutomaticSize', 'Transform', 'It grows to fit its text and what\'s in it', INST_ENUM.auto],
  pos: ['Position', 'Transform', 'Where it is in what it\'s in: Scale (0 to 1 of it) and Offset (pixels), X then Y'],
  rot: ['Rotation', 'Transform', 'Degrees, round its middle'], size: ['Size', 'Transform', 'Scale (0 to 1 of what it\'s in) and Offset (pixels), X then Y'],
  sct: ['SizeConstraint', 'Transform', 'What its Scale is of', [['xy', 'RelativeXY'], ['xx', 'RelativeXX'], ['yy', 'RelativeYY']]],
  t: ['Text', 'Text'], tc: ['TextColor3', 'Text'], f: ['Font', 'Text', '', [['fredoka', 'FredokaOne'], ['montserrat', 'Montserrat'], ['inter', 'Inter'], ['arial', 'Arial'], ['garamond', 'Garamond'], ['code', 'Code'], ['cartoon', 'Cartoon']]],
  b: ['Bold', 'Text'], it: ['Italic', 'Text'], lh: ['LineHeight', 'Text', 'Times the usual space between lines'],
  mvg: ['MaxVisibleGraphemes', 'Text', 'Only this many letters show (-1: all of them)'], rt: ['RichText', 'Text', 'Tags in the text: <b>, <i>, <u>, <s>, <font color="#ff0000" size="20">, <stroke>, <br/>'],
  tsz: ['TextSize', 'Text', 'In pixels (TextScaled off)'], ts: ['TextScaled', 'Text', 'The biggest that fits its box'], sc: ['TextStrokeColor3', 'Text', 'The outline round the letters'],
  st: ['TextStrokeTransparency', 'Text', '1: no outline, 0: a solid one'], tt: ['TextTransparency', 'Text'],
  tr: ['TextTruncate', 'Text', 'Text that doesn\'t fit ends in …', [['n', 'None'], ['e', 'AtEnd'], ['w', 'SplitWord']]], tw: ['TextWrapped', 'Text', 'Onto more lines at the spaces'],
  xa: ['TextXAlignment', 'Text', '', INST_ENUM.al3], ya: ['TextYAlignment', 'Text', '', INST_ENUM.va3],
  img: ['Image', 'Image', 'One of the game\'s pictures', INST_ENUM.img], ic: ['ImageColor3', 'Image'], itr: ['ImageTransparency', 'Image'],
  stp: ['ScaleType', 'Image', '', [['stretch', 'Stretch'], ['fit', 'Fit'], ['crop', 'Crop'], ['tile', 'Tile'], ['slice', 'Slice']]], tls: ['TileSize', 'Image', 'ScaleType Tile: one tile\'s size'],
  ssc: ['SliceScale', 'Image'], rof: ['ImageRectOffset', 'Image'], rsz: ['ImageRectSize', 'Image'], rsm: ['ResampleMode', 'Image', '', [['default', 'Default'], ['pixelated', 'Pixelated']]],
  abc: ['AutoButtonColor', 'Interaction'], mod: ['Modal', 'Interaction'], sld: ['Selected', 'Interaction'],
  so2: ['SortOrder', 'Data'], ha: ['HorizontalAlignment', 'Data', '', INST_ENUM.al3], va: ['VerticalAlignment', 'Data', '', INST_ENUM.va3],
  tags: ['Tags', 'Tags'], attrs: ['Attributes', 'Attributes']
};
const INST_UI = {
  SurfaceGui: { ic: 'sgui', tip: 'Drawn on one face of its part: put GUI objects (a TextLabel, a Frame...) in it', p: {
    face: ['Face', 'Data', 'Which side of the part it\'s on', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]],
    li: ['LightInfluence', 'Appearance', '0: it glows, as the lobby\'s signs; 1: lit as its part is'], bri: ['Brightness', 'Appearance'], top: ['AlwaysOnTop', 'Behavior', 'Seen through walls'],
    sm: ['SizingMode', 'Sizing', '', [['pps', 'PixelsPerStud'], ['fixed', 'FixedSize']]], pps: ['PixelsPerStud', 'Sizing', 'How many of its pixels a stud is (an Offset of 50: one stud)'],
    cvs: ['CanvasSize', 'Sizing', 'SizingMode FixedSize: how many pixels it is, across and down'], zib: ['ZIndexBehavior', 'Behavior', '', INST_ENUM.zib], on: ['Enabled', 'Behavior'] } },
  BillboardGui: { ic: 'bgui', tip: 'Floats over its part, turned to the camera: put GUI objects in it', p: {
    sz: ['Size', 'Data', 'How wide and tall, in studs'], off: ['StudsOffset', 'Data', 'From the middle of its part, in studs (X, Y, Z)'],
    top: ['AlwaysOnTop', 'Behavior', 'Seen through walls'], far: ['MaxDistance', 'Behavior', 'Not seen from further away than this many studs (0: from anywhere)'],
    li: ['LightInfluence', 'Appearance'], bri: ['Brightness', 'Appearance'], clip: ['ClipsDescendants', 'Behavior'], zib: ['ZIndexBehavior', 'Behavior', '', INST_ENUM.zib], on: ['Enabled', 'Behavior'] } },
  ScreenGui: { ic: 'screen', tip: 'On every player\'s screen: put GUI objects in it (it goes in the StarterGui)', p: {
    on: ['Enabled', 'Behavior'], dor: ['DisplayOrder', 'Behavior', 'A higher one is drawn over a lower one'], igi: ['IgnoreGuiInset', 'Behavior', 'From the very top of the screen, under the top bar'],
    ros: ['ResetOnSpawn', 'Behavior'], cds: ['ClipToDeviceSafeArea', 'Behavior'], sin: ['ScreenInsets', 'Behavior', '', [['core', 'CoreUISafeInsets'], ['device', 'DeviceSafeInsets'], ['none', 'None']]],
    zib: ['ZIndexBehavior', 'Behavior', '', INST_ENUM.zib] } },
  Frame: { ic: 'frame', tip: 'A box of colour (a stripe, a plate); put others in it', p: {} },
  TextLabel: { ic: 'tlabel', tip: 'Text', p: {} },
  TextButton: { ic: 'tbtn', tip: 'A button with text: it darkens under the mouse and when it\'s pressed', p: {} },
  TextBox: { ic: 'tbox2', tip: 'A box to type in (its PlaceholderText shows while it\'s empty)', p: {
    ph: ['PlaceholderText', 'Text'], phc: ['PlaceholderColor3', 'Text'], ctf: ['ClearTextOnFocus', 'Behavior'], ml: ['MultiLine', 'Behavior'], te: ['TextEditable', 'Behavior'] } },
  ImageLabel: { ic: 'image', tip: 'A picture (one of the game\'s)', p: {} },
  ImageButton: { ic: 'ibtn', tip: 'A button with a picture', p: { hi: ['HoverImage', 'Image', '', INST_ENUM.img], pi: ['PressedImage', 'Image', '', INST_ENUM.img] } },
  ScrollingFrame: { ic: 'scroll', tip: 'A frame whose inside is bigger (its CanvasSize), scrolled to CanvasPosition', p: {
    cvsz: ['CanvasSize', 'Scrolling', 'How big its inside is: Scale of it and Offset'], cvp: ['CanvasPosition', 'Scrolling', 'How far it\'s scrolled, in pixels (X, Y)'],
    acs: ['AutomaticCanvasSize', 'Scrolling', '', INST_ENUM.auto], sdir: ['ScrollingDirection', 'Scrolling', '', [['xy', 'XY'], ['x', 'X'], ['y', 'Y']]], se: ['ScrollingEnabled', 'Scrolling'],
    sbt: ['ScrollBarThickness', 'Scrolling'], sbc: ['ScrollBarImageColor3', 'Scrolling'], sbtr: ['ScrollBarImageTransparency', 'Scrolling'],
    vsp: ['VerticalScrollBarPosition', 'Scrolling', '', [['r', 'Right'], ['l', 'Left']]], eb: ['ElasticBehavior', 'Scrolling', '', [['wl', 'WhenScrollable'], ['al', 'Always'], ['nv', 'Never']]] } },
  CanvasGroup: { ic: 'cgroup', tip: 'What\'s in it drawn as one picture: GroupTransparency fades it all at once', p: {
    gc: ['GroupColor3', 'Appearance'], gt: ['GroupTransparency', 'Appearance'] } },
  ViewportFrame: { ic: 'viewport', tip: 'Draws the parts and Models in it, as its CurrentCamera sees them: drag them onto it in the Explorer', p: {
    cam: ['CurrentCamera', 'Data', 'The Camera it\'s seen by: one in it, or one in the Workspace. None: from 0, 0, 0, looking along -Z'],
    amb: ['Ambient', 'Appearance'], lc: ['LightColor', 'Appearance'], ld: ['LightDirection', 'Appearance'], ic: ['ImageColor3', 'Appearance'], itr: ['ImageTransparency', 'Appearance'] } },
  VideoFrame: { ic: 'video', tip: 'Roblox plays a video in it; here it shows its background and a play mark', p: {
    vid: ['Video', 'Data'], lp: ['Looped', 'Data'], pl: ['Playing', 'Data'], vol: ['Volume', 'Data'] } },
  UICorner: { ic: 'uicorner', tip: 'Rounds the corners of what it\'s in', p: { cr: ['CornerRadius', 'Appearance', 'Scale (of its shorter side) and Offset (pixels)'] } },
  UIStroke: { ic: 'uistroke', tip: 'An outline round what it\'s in (its text, or its edge)', p: {
    asm: ['ApplyStrokeMode', 'Data', 'Contextual: round a text\'s letters; Border: round its edge', [['ctx', 'Contextual'], ['border', 'Border']]], col: ['Color', 'Appearance'],
    lj: ['LineJoinMode', 'Appearance', '', [['round', 'Round'], ['bevel', 'Bevel'], ['miter', 'Miter']]], th: ['Thickness', 'Appearance', 'In pixels'], tr: ['Transparency', 'Appearance'], on: ['Enabled', 'Behavior'] } },
  UIGradient: { ic: 'uigrad', tip: 'Colours and fades what it\'s in across it', p: {
    cs: ['Color', 'Appearance', 'A ColorSequence: time (0 to 1) and colour, e.g. 0 #ffffff, 1 #3d8bff'], off: ['Offset', 'Appearance'], rot: ['Rotation', 'Appearance', 'Degrees (0: left to right)'],
    ns: ['Transparency', 'Appearance', 'A NumberSequence: time and transparency, e.g. 0 0, 1 1'], on: ['Enabled', 'Behavior'] } },
  UIPadding: { ic: 'uipad', tip: 'Room inside the edges of what it\'s in, for what\'s in that', p: {
    pb: ['PaddingBottom', 'Data'], pl: ['PaddingLeft', 'Data'], pr: ['PaddingRight', 'Data'], pt: ['PaddingTop', 'Data'] } },
  UIScale: { ic: 'uiscale', tip: 'What it\'s in, and all in that, bigger or smaller', p: { s: ['Scale', 'Data'] } },
  UIListLayout: { ic: 'uilist', tip: 'What\'s beside it lined up, one after another', p: {
    fd: ['FillDirection', 'Data', '', [['v', 'Vertical'], ['h', 'Horizontal']]], pad: ['Padding', 'Data', 'The gap between them'], wr: ['Wraps', 'Data', 'Onto another line when they don\'t fit'],
    hf: ['HorizontalFlex', 'Data', '', INST_ENUM.flex], vf: ['VerticalFlex', 'Data', '', INST_ENUM.flex], ila: ['ItemLineAlignment', 'Data', '', INST_ENUM.ila],
    so: ['SortOrder', 'Data', '', INST_ENUM.so] } },
  UIGridLayout: { ic: 'uigrid', tip: 'What\'s beside it in a grid of cells', p: {
    cs: ['CellSize', 'Data'], cp: ['CellPadding', 'Data'], fd: ['FillDirection', 'Data', '', [['h', 'Horizontal'], ['v', 'Vertical']]], mc: ['FillDirectionMaxCells', 'Data', '0: as many as fit'],
    sco: ['StartCorner', 'Data', '', [['tl', 'TopLeft'], ['tr', 'TopRight'], ['bl', 'BottomLeft'], ['br', 'BottomRight']]], so: ['SortOrder', 'Data', '', INST_ENUM.so] } },
  UITableLayout: { ic: 'uitable', tip: 'What\'s beside it as the rows of a table, what\'s in each as its cells', p: {
    fd: ['FillDirection', 'Data', '', [['v', 'Vertical'], ['h', 'Horizontal']]], fec: ['FillEmptySpaceColumns', 'Data'], fer: ['FillEmptySpaceRows', 'Data'],
    ma: ['MajorAxis', 'Data', '', [['row', 'RowMajor'], ['col', 'ColumnMajor']]], pad: ['Padding', 'Data'], so: ['SortOrder', 'Data', '', INST_ENUM.so] } },
  UIPageLayout: { ic: 'uipage', tip: 'What\'s beside it as pages, the first one showing', p: {
    fd: ['FillDirection', 'Data', '', [['h', 'Horizontal'], ['v', 'Vertical']]], pad: ['Padding', 'Data'], anim: ['Animated', 'Data'], circ: ['Circular', 'Data'],
    ed: ['EasingDirection', 'Data', '', [['out', 'Out'], ['in', 'In'], ['inout', 'InOut']]], es: ['EasingStyle', 'Data'], tt: ['TweenTime', 'Data'],
    gie: ['GamepadInputEnabled', 'Behavior'], swe: ['ScrollWheelInputEnabled', 'Behavior'], tie: ['TouchInputEnabled', 'Behavior'], so: ['SortOrder', 'Data', '', INST_ENUM.so] } },
  UIAspectRatioConstraint: { ic: 'uiaspect', tip: 'Keeps what it\'s in as wide as tall times this', p: {
    ar: ['AspectRatio', 'Data', 'Width over height'], at: ['AspectType', 'Data', '', [['fit', 'FitWithinMaxSize'], ['scale', 'ScaleWithParentSize']]], da: ['DominantAxis', 'Data', '', [['w', 'Width'], ['h', 'Height']]] } },
  UISizeConstraint: { ic: 'uisize', tip: 'Never smaller or bigger than these, in pixels', p: { mx: ['MaxSize', 'Data', '100000: no most (inf)'], mn: ['MinSize', 'Data'] } },
  UITextSizeConstraint: { ic: 'uitsize', tip: 'TextScaled text never smaller or bigger than these', p: { mx: ['MaxTextSize', 'Data'], mn: ['MinTextSize', 'Data'] } },
  UIFlexItem: { ic: 'uiflex', tip: 'How it grows or shrinks in a UIListLayout', p: {
    fm: ['FlexMode', 'Data', '', [['n', 'None'], ['grow', 'Grow'], ['shrink', 'Shrink'], ['fill', 'Fill'], ['custom', 'Custom']]], gr: ['GrowRatio', 'Data'], sr: ['ShrinkRatio', 'Data'],
    ila: ['ItemLineAlignment', 'Data', '', INST_ENUM.ila] } },
  ProximityPrompt: { ic: 'prompt', tip: 'Near it, its key does its Action. In a part it\'s at the part\'s middle, in an Attachment where that is, in a Model at its PrimaryPart (one with none doesn\'t show it)', p: {
    at: ['ActionText', 'Data', 'What the prompt says it does'], ot: ['ObjectText', 'Data', 'What it\'s on (shown smaller)'],
    act: ['Action', 'Behavior', 'What it does by itself, with no script. A script\'s Triggered hears it either way', [['none', 'Nothing'], ['avatar', 'Avatar Editor'], ['range', 'Shooting Range'], ['lobby', 'Back to the Lobby'], ['tp', 'Teleport'], ['msg', 'Message'], ['page', 'Website page']]],
    arg: ['Target', 'Behavior'], trig: ['Trigger', 'Behavior', '', [['key', 'Its key'], ['touch', 'Walking into the part']]],
    kc: ['KeyboardKeyCode', 'Input', 'The key that does it: it\'s shown on the prompt. (Interact: whatever key each player has for Interact, in Settings)', [...'EFRQGTXZCVBHJKLYUIOPNM'].map(x => [x, x]).concat([['use', 'Interact']])],
    hold: ['HoldDuration', 'Behavior', 'Seconds the key is held (0: a press)'], dist: ['MaxActivationDistance', 'Behavior', 'How near you have to be, in studs, to where it shows'],
    rlos: ['RequiresLineOfSight', 'Behavior', 'Not shown with a wall between'], exc: ['Exclusivity', 'Behavior', '', [['one', 'OnePerButton'], ['glob', 'OneGlobally'], ['always', 'AlwaysShow']]],
    cp: ['ClickablePrompt', 'Behavior', 'A click or tap on it works as its key'], sty: ['Style', 'Appearance', '', [['default', 'Default'], ['custom', 'Custom']]],
    uo: ['UIOffset', 'Appearance', 'Moves it on the screen, in pixels (X, Y)'], on: ['Enabled', 'Behavior'] } },
  Texture: { ic: 'texture', tip: 'A picture repeated across one face of its part (StudsPerTile: how big one is)', p: {
    face: ['Face', 'Data', 'Which side of the part it\'s on', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]],
    tex: ['Texture', 'Appearance', 'A picture: one of the game\'s, or one you upload (the ▼, then Upload)'], col: ['Color3', 'Appearance', 'Multiplies the picture\'s colours (white: as it is)'],
    tr: ['Transparency', 'Appearance'], ou: ['OffsetStudsU', 'Appearance', 'Moves it across, in studs'], ov: ['OffsetStudsV', 'Appearance', 'Moves it up, in studs'],
    su: ['StudsPerTileU', 'Appearance', 'How wide one picture is, in studs'], sv: ['StudsPerTileV', 'Appearance', 'How tall one picture is, in studs'], z: ['ZIndex', 'Appearance', 'Higher is drawn over lower on the same face'] } },
  Decal: { ic: 'decal', tip: 'A picture stretched over one face of its part', p: {
    face: ['Face', 'Data', 'Which side of the part it\'s on', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]],
    tex: ['Texture', 'Appearance', 'A picture: one of the game\'s, or one you upload (the ▼, then Upload)'], col: ['Color3', 'Appearance', 'Multiplies the picture\'s colours (white: as it is)'],
    tr: ['Transparency', 'Appearance'], z: ['ZIndex', 'Appearance', 'Higher is drawn over lower on the same face'] } },
  PointLight: { ic: 'bulb', tip: 'A light at its part\'s middle, every way', p: {
    col: ['Color', 'Appearance'], br: ['Brightness', 'Appearance'], rg: ['Range', 'Appearance', 'How far it reaches, in studs (120 at most)'], sh: ['Shadows', 'Appearance', 'The map\'s parts cast shadows in its light'], on: ['Enabled', 'Behavior'] } },
  SpotLight: { ic: 'spot', tip: 'A cone of light out of one side of its part', p: {
    face: ['Face', 'Data', 'Which way it shines (in an Attachment: along the attachment\'s own axes)', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]], an: ['Angle', 'Appearance', 'How wide its cone is, in degrees (180 at most)'],
    col: ['Color', 'Appearance'], br: ['Brightness', 'Appearance'], rg: ['Range', 'Appearance', 'How far it reaches, in studs (120 at most)'], sh: ['Shadows', 'Appearance', 'The map\'s parts cast shadows in its light'], on: ['Enabled', 'Behavior'] } },
  SurfaceLight: { ic: 'surfl', tip: 'Light off a whole side of its part, as a ceiling panel gives', p: {
    face: ['Face', 'Data', 'Which side of its part it shines from (in an Attachment: it\'s a SpotLight)', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']]], an: ['Angle', 'Appearance', 'How wide it spreads from the side, in degrees (180 at most)'],
    col: ['Color', 'Appearance'], br: ['Brightness', 'Appearance'], rg: ['Range', 'Appearance', 'How far it reaches, in studs (120 at most)'], sh: ['Shadows', 'Appearance', 'The map\'s parts cast shadows in its light'], on: ['Enabled', 'Behavior'] } },
  StarterGui: { ic: 'sgsvc', tip: 'What\'s on every player\'s screen: ScreenGuis go in it', p: {} },
  // (Roblox Studio's Lighting and all that goes in it (their ask, 2026-12-22), its Properties in Roblox's groups. Lengths in studs)
  Lighting: { ic: 'sun', tip: 'The map\'s light: the sun, the ambient, the fog. A Sky, an Atmosphere and the screen effects go in it', p: {
    am: ['Ambient', 'Appearance', 'The light where the sky doesn\'t reach (indoors, under a roof), from every side the same'], br: ['Brightness', 'Appearance', 'How bright the sun is (the moon at night)'],
    cb: ['ColorShift_Bottom', 'Appearance', 'Light on the sides turned away from the sun'], ct: ['ColorShift_Top', 'Appearance', 'A colour added to the sun\'s light'],
    ed: ['EnvironmentDiffuseScale', 'Appearance', 'Light from the sky itself, in its colours, on top of the ambient (0 to 1)'], es: ['EnvironmentSpecularScale', 'Appearance', 'The sky mirrored in what\'s shiny (0 to 1)'],
    gs: ['GlobalShadows', 'Appearance', 'Off: no shadows, no indoors, only Ambient everywhere'], lam: ['LightAttenuationMode', 'Appearance', 'How a PointLight\'s, a SpotLight\'s and a SurfaceLight\'s light fades with distance', [['leg', 'Legacy'], ['real', 'Realistic']]],
    ls: ['LightingStyle', 'Appearance', 'Soft: wide soft shadows and no shine', [['r', 'Realistic'], ['s', 'Soft']]], oa: ['OutdoorAmbient', 'Appearance', 'The light where the sky does reach (never less than Ambient)'],
    pq: ['PrioritizeLightingQuality', 'Appearance', 'Off: the map is drawn further, with fewer lights at once'], ss: ['ShadowSoftness', 'Appearance', '0: hard edges, 1: soft ones (LightingStyle Realistic)'],
    ao: ['AmbientOcclusionIntensity', 'Ambient Occlusion', 'How much darker the ambient is in corners and under things'],
    ti: ['ClockTime', 'Data', 'The hour, 0 to 24: where the sun is (it rises at 6 and sets at 18)'], la: ['GeographicLatitude', 'Data', 'How far north, in degrees: how high the sun climbs'],
    ex: ['ExposureCompensation', 'Exposure', '1: twice as bright, -1: half as bright'], fc: ['FogColor', 'Fog'], fe: ['FogEnd', 'Fog', 'Where the fog has covered everything, in studs (an Atmosphere takes its place)'], fs: ['FogStart', 'Fog', 'Where the fog starts, in studs'] } },
  Sky: { ic: 'sky', tip: 'The sky: six pictures round the map, the stars, the sun and the moon', p: {
    cb: ['CelestialBodiesShown', 'Appearance', 'The sun, the moon'], ma: ['MoonAngularSize', 'Appearance', 'Degrees'], mt: ['MoonTextureId', 'Appearance', 'A picture for the moon'],
    bk: ['SkyboxBk', 'Appearance', 'The picture behind (toward +Z)'], dn: ['SkyboxDn', 'Appearance', 'The picture below'], ft: ['SkyboxFt', 'Appearance', 'The picture in front (toward -Z)'], lf: ['SkyboxLf', 'Appearance', 'The picture on the left (toward -X)'],
    rt: ['SkyboxRt', 'Appearance', 'The picture on the right (toward +X)'], up: ['SkyboxUp', 'Appearance', 'The picture above'], so: ['SkyboxOrientation', 'Appearance', 'Turns the six pictures, in degrees'],
    sc: ['StarCount', 'Appearance', 'How many stars at night (5000 at most)'], sa: ['SunAngularSize', 'Appearance', 'Degrees'], st: ['SunTextureId', 'Appearance', 'A picture for the sun'] } },
  Atmosphere: { ic: 'atmo', tip: 'Air: far things fade into it (in place of the fog)', p: {
    de: ['Density', 'Appearance', 'How thick the air is'], of: ['Offset', 'Appearance', '0: far things fade into the sky; 1: they keep a silhouette against it'], sd: ['StartDistance', 'Appearance', 'Clear up to this many studs away'],
    col: ['Color', 'State', 'The air\'s colour'], dc: ['Decay', 'State', 'Its colour away from the sun (with Haze and Glare)'], gl: ['Glare', 'State', 'A glow round the sun (with Haze)'], hz: ['Haze', 'State', 'Haze over the horizon'] } },
  Clouds: { ic: 'cloud', tip: 'Clouds across the sky, drifting', p: { col: ['Color', 'Appearance'], cv: ['Cover', 'Appearance', 'How much of the sky they cover'], de: ['Density', 'Appearance', 'How thick they are'], on: ['Enabled', 'Behavior'] } },
  BloomEffect: { ic: 'fx', tip: 'What\'s bright glows', p: { in: ['Intensity', 'State'], sz: ['Size', 'State', 'How far the glow reaches, in pixels (56 at most)'], th: ['Threshold', 'State', 'How bright it must be to glow'], on: ['Enabled', 'State'] } },
  BlurEffect: { ic: 'fx', tip: 'The whole view blurred', p: { sz: ['Size', 'State', 'In pixels (56 at most)'], on: ['Enabled', 'State'] } },
  ColorCorrectionEffect: { ic: 'fx', tip: 'The view\'s brightness, contrast, saturation and tint', p: { bri: ['Brightness', 'State', '-1: black, 1: white'], con: ['Contrast', 'State', '-1 to 1'], sat: ['Saturation', 'State', '-1: grey, 1: twice as colourful'], tc: ['TintColor', 'State'], on: ['Enabled', 'State'] } },
  ColorGradingEffect: { ic: 'fx', tip: 'How bright colours are brought down to the screen', p: { tp: ['TonemapperPreset', 'State', 'Retro: Roblox before 2019, softer colours and less contrast', [['def', 'Default'], ['ret', 'Retro']]], on: ['Enabled', 'State'] } },
  DepthOfFieldEffect: { ic: 'fx', tip: 'Sharp at one distance, blurred nearer and further', p: { fi: ['FarIntensity', 'State', 'How blurred what\'s further is'], fd: ['FocusDistance', 'State', 'What\'s sharp, in studs from the camera'], ir: ['InFocusRadius', 'State', 'And this many studs either side of it'], ni: ['NearIntensity', 'State', 'How blurred what\'s nearer is'], on: ['Enabled', 'State'] } },
  SunRaysEffect: { ic: 'fx', tip: 'Light streaming past what\'s in front of the sun', p: { in: ['Intensity', 'State'], sp: ['Spread', 'State', 'How wide the rays spread'], on: ['Enabled', 'State'] } },
  // (Roblox Studio's Attachment (their ask, 2026-12-21: "add attachment like roblox studio's attachment"): a point on its part,
  // in its part's own frame; a ProximityPrompt, a PointLight or a BillboardGui in it is there instead of the part's middle)
  // (the 3D in a ViewportFrame: their ask, 2026-12-22, view3d.js. hide: kept, not shown)
  Camera: { ic: 'cam', tip: 'What a ViewportFrame is seen by, if it\'s its CurrentCamera', p: {
    pos: ['Position', 'Transform', 'Where it is, in studs (X, Y, Z)'], ori: ['Orientation', 'Transform', 'Degrees round X, Y and Z: it looks along its Front (-Z)'], fov: ['FieldOfView', 'Data', 'How wide it sees, in degrees up and down'] } },
  Part: { ic: 'part', tip: 'A part in a ViewportFrame: drawn there, not in the Workspace. Drag it onto the Workspace to have it back', p: {
    pos: ['Position', 'Transform', 'In studs (X, Y, Z)'], ori: ['Orientation', 'Transform', 'Degrees round X, Y and Z'], sz: ['Size', 'Transform', 'In studs (X, Y, Z). One number: every side'],
    shp: ['Shape', 'Part', '', [['block', 'Block'], ['ball', 'Ball'], ['cyl', 'Cylinder'], ['+z', 'Wedge (rises to +Z)'], ['-z', 'Wedge (rises to -Z)'], ['+x', 'Wedge (rises to +X)'], ['-x', 'Wedge (rises to -X)'], ['cw', 'CornerWedge']]],
    col: ['Color', 'Appearance'], mat: ['Material', 'Appearance'], tr: ['Transparency', 'Appearance', '0 to 1 (1: not drawn)'], rf: ['Reflectance', 'Appearance', '0 to 1'], cs: ['CastShadow', 'Appearance'],
    anc: ['Anchored', 'Behavior'], cc: ['CanCollide', 'Behavior'], lk: ['Locked', 'Behavior'] } },
  Model: { ic: 'model', tip: 'A Model in a ViewportFrame: its parts are drawn there', hide: ['sc', 'ori'], p: { pp: ['PrimaryPart', 'Data', 'The part in it that says where the Model is'] } },
  Folder: { ic: 'folder', tip: 'Keeps things together', p: {} },
  WorldModel: { ic: 'model', tip: 'Holds parts and Models in a ViewportFrame', p: {} },
  // (welds: their ask, 2026-12-22, welds.js)
  Weld: { ic: 'weld', tip: 'Holds two parts together, Part1 where C0 and C1 say it is to Part0: move one and the other goes with it', p: {
    p0: ['Part0', 'Data', 'One of the two parts it holds together'], p1: ['Part1', 'Data', 'The other: it goes where the Weld says it is to Part0'],
    c0: ['C0.Position', 'Data', 'The joint on Part0, from its middle, in studs. Part1.CFrame * C1 is Part0.CFrame * C0'], r0: ['C0.Orientation', 'Data', 'Degrees'],
    c1: ['C1.Position', 'Data', 'The joint on Part1, from its middle, in studs'], r1: ['C1.Orientation', 'Data', 'Degrees'], on: ['Enabled', 'Behavior', 'Off: it holds nothing'] } },
  WeldConstraint: { ic: 'weldc', tip: 'Holds two parts together as they are: they fall, turn and are pushed as one (one of them Anchored: both stay)', p: {
    p0: ['Part0', 'Parts', 'One of the two parts it holds together'], p1: ['Part1', 'Parts', 'The other'], on: ['Enabled', 'Behavior', 'Off: it holds nothing'] } },
  Motor6D: { ic: 'motor', tip: 'A joint, as the ones in a character: Part1 where C0 and C1 say it is to Part0. Scripts turn it by its Transform, or its C0', p: {
    p0: ['Part0', 'Data', 'The part that Part1 hangs on'], p1: ['Part1', 'Data', 'The part it turns: it goes where C0 and C1 say'],
    c0: ['C0.Position', 'Data', 'The joint on Part0, from its middle, in studs. Part1.CFrame * C1 is Part0.CFrame * C0 (and its Transform)'], r0: ['C0.Orientation', 'Data', 'Degrees'],
    c1: ['C1.Position', 'Data', 'The joint on Part1, from its middle, in studs'], r1: ['C1.Orientation', 'Data', 'Degrees'],
    da: ['DesiredAngle', 'Data', 'It turns to this, round its own Z (radians), MaxVelocity a frame'], mv: ['MaxVelocity', 'Data', 'The most it turns in a frame (radians) on its way to DesiredAngle'], on: ['Enabled', 'Behavior', 'Off: it holds nothing'] } },
  // (a body's own: RIG_BODY)
  Humanoid: { ic: 'human', tip: 'What makes the Model somebody: its Health, its name, how fast it walks and how high it jumps', p: {
    ws: ['WalkSpeed', 'Game', 'Studs a second'], jh: ['JumpHeight', 'Jump Settings', 'In studs (UseJumpPower off)'], jp: ['JumpPower', 'Jump Settings', 'With UseJumpPower on'], ujp: ['UseJumpPower', 'Jump Settings', 'On: it jumps by JumpPower. Off: by JumpHeight'],
    hh: ['HipHeight', 'Game', 'From the ground to the bottom of its HumanoidRootPart, in studs'], ar: ['AutoRotate', 'Control', 'It turns the way it walks'], rn: ['RequiresNeck', 'Behavior', 'With its Neck gone it dies'],
    ddt: ['DisplayDistanceType', 'Data', 'None: no name and no health bar over it', [['v', 'Viewer'], ['s', 'Subject'], ['n', 'None']]], hdt: ['HealthDisplayType', 'Data', 'When its health bar shows', [['d', 'DisplayWhenDamaged'], ['on', 'AlwaysOn'], ['off', 'AlwaysOff']]] } },
  Animator: { ic: 'anim', tip: 'What plays a character\'s animations (the game\'s own, here)', p: {} },
  BodyColors: { ic: 'bodyc', tip: 'The colours of its body: each is the parts\' of that name', p: { h: ['HeadColor3', 'Data'], la: ['LeftArmColor3', 'Data'], ll: ['LeftLegColor3', 'Data'], ra: ['RightArmColor3', 'Data'], rl: ['RightLegColor3', 'Data'], tc: ['TorsoColor3', 'Data'] } },
  Attachment: { ic: 'attach', tip: 'A point: in a part, from its middle, in a Model from its pivot, in a Rig from its HumanoidRootPart, anywhere else in the world. A ProximityPrompt, a light or a BillboardGui in it is there', p: {
    pos: ['Position', 'Data', 'From the middle of the part it\'s in (or its Model\'s pivot, or the Attachment it\'s in), along that one\'s own X, Y and Z, in studs. In none of them: in the world'], ori: ['Orientation', 'Data', 'Degrees round the X, Y and Z of what it\'s in'],
    vis: ['Visible', 'Appearance', 'A small ball where it is, in the game too'] } },
  // (scripts and what goes with them, the services: their ask, 2026-12-22, "script use Lua the same as roblox studio")
  ClickDetector: { ic: 'cdet', tip: 'Its part can be clicked: a script hears it by its MouseClick', p: { mad: ['MaxActivationDistance', 'Data', 'From this many studs away at most'] } },
  Sound: { ic: 'sound', tip: 'One of the game\'s sounds: a script plays it with :Play(), from its part (anywhere else: the same everywhere)', p: {
    sid: ['SoundId', 'Data', 'One of the game\'s own sounds'], vol: ['Volume', 'Data', '0 to 10'], pl: ['Playing', 'Playback', 'It plays once as the map starts'] } },
  Script: { ic: 'script', tip: 'Lua that runs on the server, once for everyone', p: {
    on: ['Enabled', 'Behavior', 'Off: it doesn\'t run'], rc: ['RunContext', 'Behavior', 'Legacy: on the server, in ServerScriptService or the Workspace. Server: on the server, anywhere but ServerStorage and the Starter ones. Client: in each player\'s game', [['leg', 'Legacy'], ['srv', 'Server'], ['cli', 'Client']]], src: ['Source', 'Script'] } },
  LocalScript: { ic: 'lscript', tip: 'Lua that runs in each player\'s own game: in StarterPlayerScripts, StarterCharacterScripts, StarterGui, StarterPack or ReplicatedFirst', p: { on: ['Enabled', 'Behavior', 'Off: it doesn\'t run'], src: ['Source', 'Script'] } },
  ModuleScript: { ic: 'mscript', tip: 'Lua other scripts share: require() runs it once and gives back what it returns', p: { src: ['Source', 'Script'] } },
  RemoteEvent: { ic: 'remote', tip: 'Tells the server something from a player\'s game (FireServer), or a player\'s game from the server (FireClient, FireAllClients)', p: {} },
  UnreliableRemoteEvent: { ic: 'remote', tip: 'A RemoteEvent for what\'s sent all the time', p: {} },
  RemoteFunction: { ic: 'remotef', tip: 'Asks the server something and waits for its answer (InvokeServer)', p: {} },
  BindableEvent: { ic: 'bind', tip: 'Tells other scripts on the same side something (Fire)', p: {} },
  BindableFunction: { ic: 'bindf', tip: 'Asks another script on the same side something and waits for its answer (Invoke)', p: {} },
  Configuration: { ic: 'config', tip: 'Holds values that set something up', p: {} },
  StringValue: { ic: 'valstr', tip: 'Holds text', p: { v: ['Value', 'Data'] } }, NumberValue: { ic: 'valnum', tip: 'Holds a number', p: { v: ['Value', 'Data'] } }, IntValue: { ic: 'valnum', tip: 'Holds a whole number', p: { v: ['Value', 'Data'] } },
  BoolValue: { ic: 'valbool', tip: 'Holds true or false', p: { v: ['Value', 'Data'] } }, Color3Value: { ic: 'valcol', tip: 'Holds a colour', p: { v: ['Value', 'Data'] } }, Vector3Value: { ic: 'valv3', tip: 'Holds a Vector3', p: { v: ['Value', 'Data'] } },
  ObjectValue: { ic: 'valobj', tip: 'Holds something else: a part', p: { v: ['Value', 'Data', 'A part of the Workspace'] } },
  Workspace: { ic: 'map', tip: 'The map: its parts, Models, Folders, rigs and starts', p: { gv: ['Gravity', 'Behavior', 'In studs a second, each second (Roblox\'s is 196.2, the game\'s own pull: half of it, half the pull)'] } },
  ReplicatedFirst: { ic: 'rfirst', tip: 'Its LocalScripts run in each player\'s game before anything else', p: {} },
  ReplicatedStorage: { ic: 'rstore', tip: 'What the server\'s scripts and the players\' both use: ModuleScripts, RemoteEvents, parts and GUIs to copy', p: {} },
  ServerScriptService: { ic: 'sss', tip: 'Scripts that run on the server', p: {} },
  ServerStorage: { ic: 'sstore', tip: 'What only the server\'s scripts can reach: parts and Models to copy, ModuleScripts', p: {} },
  StarterPack: { ic: 'spack', tip: 'What\'s in every player\'s Backpack: LocalScripts run from it', p: {} },
  StarterPlayer: { ic: 'splayer', tip: 'How every player starts', p: { ws: ['CharacterWalkSpeed', 'Movement', 'Studs a second (16: as fast as the game\'s own walk)'], jh: ['CharacterJumpHeight', 'Movement', 'In studs (7.2: as high as the game\'s own jump)'] } },
  StarterPlayerScripts: { ic: 'sps', tip: 'LocalScripts that run once, when a player comes in', p: {} },
  StarterCharacterScripts: { ic: 'scs', tip: 'Scripts put in each player\'s character every time it appears', p: {} },
  SoundService: { ic: 'snds', tip: 'Sounds that play the same everywhere', p: {} }
};
/** a property's label row: [label, group, tip, enum names] (the class's own, else the shared one) */
const instLabel = (c, key) => (INST_UI[c] && INST_UI[c].p[key]) || (key === 'so' && INST_SCHEMA[c] && INST_SCHEMA[c].t === 'mod' ? INST_LBL.so2 : INST_LBL[key]) || [key, 'Data'];
/** the properties that are lengths: kept in the game's units, shown and typed in studs (studio.js SD_STUD, their ask
    2026-12-21: "use studs instead of meters") */
const INST_LEN = { Weld: ['c0', 'c1'], Motor6D: ['c0', 'c1'], Part: ['pos', 'sz'], Camera: ['pos'], BillboardGui: ['sz', 'off', 'far'], ProximityPrompt: ['dist'], PointLight: ['rg'], SpotLight: ['rg'], SurfaceLight: ['rg'], Attachment: ['pos'] };
/*LABELSEND*/
/** where a new one goes with nothing selected that can hold it (Insert Object): the service's key */
const INST_HOME = { ScreenGui: 'sgui', Script: 'sss', LocalScript: 'sps', ModuleScript: 'rstore', RemoteEvent: 'rstore', UnreliableRemoteEvent: 'rstore', RemoteFunction: 'rstore', BindableEvent: 'rstore', BindableFunction: 'rstore', Sound: 'snd', Attachment: 'ws' };
for (const c of Object.keys(INST_SCHEMA)) if (INST_SCHEMA[c].t === 'light') INST_HOME[c] = 'light'; else if (INST_SCHEMA[c].t === 'val') INST_HOME[c] = 'rstore';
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
/** an object (kept or packed) with every property: its defaults where it hasn't one (what's in it: as it is) */
function instFull(o) {
  const s = INST_SCHEMA[o.c], out = { i: o.i, c: o.c };
  if (o.n) out.n = o.n;
  if (s) for (const [k, ty, op, def] of s.p) out[k] = instVal(o[k], ty, op, Array.isArray(def) ? def.slice() : def && typeof def === 'object' ? {} : def);
  if (o.k) out.k = o.k;
  return out;
}
/** a copy of an object with new ids (its kids' too): pasted, duplicated */
function instFresh(o) { return instFreshAll([o])[0]; }
/** ... of several copied together: what goes by one of them, or by one in them (a ViewportFrame's CurrentCamera, a weld's Part1), goes
    by its copy */
function instFreshAll(list) {
  const out = JSON.parse(JSON.stringify(list)), ids = new Map();
  const walk = x => { const i = instId(); ids.set(x.i, i); x.i = i; if (Array.isArray(x.k)) x.k.forEach(walk); };
  out.forEach(walk);
  instRefs(out, ids, true);
  return out;
}
/** objects (a list, changed in place) with what they go by an id for (a weld's Part0, Part1) made ids' (old -> new: what was copied
    with them); one that's not among them: none (keep: as it was) */
function instRefs(list, ids, keep) {
  // (a Rig's Head, 'k3f0a1/Head': its copy's)
  const to = r => { const i = r.indexOf('/'), a = i < 0 ? r : r.slice(0, i); return ids.has(a) ? ids.get(a) + (i < 0 ? '' : r.slice(i)) : keep || RIG_ROLE[r] !== undefined ? r : ''; };          // (a Rig's own part, by its name alone: in it as it was)
  for (const o of list || []) {
    for (const [k, ty] of (INST_SCHEMA[o.c] || { p: [] }).p) if (ty === 'ref' && o[k]) o[k] = to(o[k]);
    instRefs(o.k, ids, keep);
  }
  return list;
}
/** a part's list of objects (or the StarterGui's: inside 'sgui'), each with every property (drawn) */
function instCleanList(list, inside) { return INST_K.list(list, inside || 'part', false); }
/** the same, each with only what's not at its default (kept: what the server keeps too) */
function instPackList(list, inside) { return INST_K.list(list, inside || 'part', true); }

// ---------------------------------------------------------------- a GUI's picture (their ask, 2026-12-21: as Roblox's)
/* Laid out as Roblox lays out GUI objects: each one's Size (Scale of what it's in, after its UIPadding, plus Offset pixels,
   times the UIScales it's in), its constraints (UISizeConstraint, UIAspectRatioConstraint), then its place: its Position
   less AnchorPoint times its size, or a layout's (a UIListLayout, UIGridLayout, UITableLayout or UIPageLayout beside it).
   Drawn in ZIndex order among those in the same thing (ZIndexBehavior Sibling; the last on top when they're the same),
   each turned round its middle by Rotation, its background (UICorner rounds it), its border, its picture or text, its
   UIStroke and UIGradient, what's in it after (cut at its edges if ClipsDescendants; a ScrollingFrame's scrolled). A
   CanvasGroup is drawn as one picture, faded by its GroupTransparency. Where each one went is kept too (hits), for the
   pointer: guis.js, which works the buttons, scrolls and types (Guis.st: how each looks now) */
const instUd = (u, len, S) => u[0] * len + u[1] * S;
const instMod = (o, c) => (o.k || []).find(x => x.c === c && x.on !== false);
const instAlign = (a, space) => (a === 'c' || a === 'center' ? space / 2 : a === 'r' || a === 'b' || a === 'end' ? space : 0);
const _instOv = new WeakMap();      // (a UITableLayout's cells: where their row puts them)
const INST_M0 = [1, 0, 0, 1, 0, 0];
/** matrix m (a canvas's: a b c d e f) turned rot degrees round the middle of r: a GUI object's Rotation */
function instTurn(m, r, rot) {
  const t = rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), x = r.x + r.w / 2, y = r.y + r.h / 2, e = x - x * c + y * s, f = y - x * s - y * c;
  return [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
}
/** a point of the GUI as it is before m (instTurn's, which only turns) */
const instBack = (m, x, y) => [m[0] * (x - m[4]) + m[1] * (y - m[5]), m[2] * (x - m[4]) + m[3] * (y - m[5])];
/** a colour ('#rrggbb') darker: k of it left (AutoButtonColor) */
const instDim = (c, k) => '#' + [1, 3, 5].map(i => Math.round((parseInt(c.slice(i, i + 2), 16) || 0) * k).toString(16).padStart(2, '0')).join('');
/** draw a GUI (full: instCleanList's) on a canvas W x H; kx, ky: the canvas's pixels a GUI pixel. probe: { i (an object's
    id) } gets its AbsolutePosition, AbsoluteSize, text bounds... back (the Studio's Properties). hits: a list to put where
    each object is in, as they're drawn: { o, r (its box), m (how it's turned: instBack), clip (what cuts it off), up (the
    one it's in), S (its scale), bars (a ScrollingFrame's: how far it goes, its bars) } */
function instDraw(g, W, H, gui, kx, ky, probe, hits) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  g.setTransform(kx, 0, 0, ky, 0, 0);
  const X = { kx, ky, probe: probe || null, hits: hits || null, m: INST_M0, clip: null, up: null };
  const us = instMod(gui, 'UIScale');
  instKids(g, gui, { x: 0, y: 0, w: W / kx, h: H / ky }, us ? us.s : 1, X, 0);
}
/** what's in par (a GUI or a GUI object), in R (its rect, GUI pixels), S: the UIScales it's in */
function instKids(g, par, R, S, X, depth) {
  const kids = par.k;
  if (!kids || !kids.length || depth > INST_DEPTH) return;
  const pad = instMod(par, 'UIPadding');
  let C = R;
  if (pad) {
    const l = instUd(pad.pl, R.w, S), r = instUd(pad.pr, R.w, S), t = instUd(pad.pt, R.h, S), b = instUd(pad.pb, R.h, S);
    C = { x: R.x + l, y: R.y + t, w: Math.max(0, R.w - l - r), h: Math.max(0, R.h - t - b) };
  }
  const objs = kids.filter(o => INST_SCHEMA[o.c] && INST_SCHEMA[o.c].t === 'obj' && o.on !== false);
  if (!objs.length) return;
  const L = instLayout(g, par, objs, C, S, X);
  const order = objs.slice().sort((a, b) => a.z - b.z);
  for (const o of order) instObj(g, o, L.get(o), S, X, depth);
}
/** an object's size in container C (its constraints and UIScale on it): { w, h, own (its UIScale) } */
function instSize(g, o, C, S, X) {
  const bw = o.sct === 'yy' ? C.h : C.w, bh = o.sct === 'xx' ? C.w : C.h;
  let w = o.size[0] * bw + o.size[1] * S, h = o.size[2] * bh + o.size[3] * S;
  if (o.as !== 'n') {
    const fit = instContent(g, o, S, X);
    if (o.as.includes('x')) w = Math.max(w, fit.w);
    if (o.as.includes('y')) h = Math.max(h, fit.h);
  }
  const sc = instMod(o, 'UISizeConstraint');
  if (sc) {
    w = Math.max(sc.mn[0] * S, Math.min(sc.mx[0] >= 100000 ? Infinity : sc.mx[0] * S, w));
    h = Math.max(sc.mn[1] * S, Math.min(sc.mx[1] >= 100000 ? Infinity : sc.mx[1] * S, h));
  }
  const ar = instMod(o, 'UIAspectRatioConstraint');
  if (ar && ar.ar > 0 && w > 0 && h > 0) {
    if (ar.at === 'fit') { if (w / h > ar.ar) w = h * ar.ar; else h = w / ar.ar; }
    else if (ar.da === 'w') h = w / ar.ar; else w = h * ar.ar;
  }
  const us = instMod(o, 'UIScale'), own = us ? us.s : 1;
  return { w: Math.max(0, w) * own, h: Math.max(0, h) * own, own };
}
/** AutomaticSize's: how big its text, or what's in it, needs it to be */
function instContent(g, o, S, X) {
  let w = 0, h = 0;
  if (INST_TEXTS.includes(o.c)) { const m = instTextMeasure(g, o, S); w = m.w; h = m.h; }
  for (const k of o.k || []) {
    if (!INST_SCHEMA[k.c] || INST_SCHEMA[k.c].t !== 'obj' || k.on === false) continue;
    w = Math.max(w, k.pos[1] * S + k.size[1] * S);
    h = Math.max(h, k.pos[3] * S + k.size[3] * S);
  }
  const pad = instMod(o, 'UIPadding');
  if (pad) { w += pad.pl[1] * S + pad.pr[1] * S; h += pad.pt[1] * S + pad.pb[1] * S; }
  return { w, h };
}
/** where each of objs goes in C: a Map of them to { x, y, w, h, own } */
function instLayout(g, par, objs, C, S, X) {
  const L = new Map(), Z = new Map(objs.map(o => [o, instSize(g, o, C, S, X)]));
  const lay = (par.k || []).find(x => INST_LAYOUTS.includes(x.c));
  const free = o => {
    const z = Z.get(o), ov = _instOv.get(o);
    if (ov) return Object.assign({ own: z.own }, ov);
    return { x: C.x + o.pos[0] * C.w + o.pos[1] * S - o.ap[0] * z.w, y: C.y + o.pos[2] * C.h + o.pos[3] * S - o.ap[1] * z.h, w: z.w, h: z.h, own: z.own };
  };
  if (!lay) { for (const o of objs) L.set(o, free(o)); return L; }
  const sorted = objs.slice().sort(lay.so === 'name' ? (a, b) => (a.n || a.c).localeCompare(b.n || b.c) : (a, b) => a.lo - b.lo);
  const put = (o, x, y, w, h) => L.set(o, { x, y, w, h, own: Z.get(o).own });
  if (lay.c === 'UIListLayout' || lay.c === 'UIPageLayout') {
    const V = lay.fd === 'v', main = V ? C.h : C.w, cross = V ? C.w : C.h, gap = instUd(lay.pad, main, S);
    const ms = o => (V ? Z.get(o).h : Z.get(o).w), cs = o => (V ? Z.get(o).w : Z.get(o).h);
    // (Wraps: onto another line where the next one doesn't fit)
    const lines = [];
    let cur = [], used = 0;
    for (const o of sorted) {
      if (lay.c === 'UIListLayout' && lay.wr && cur.length && used + gap + ms(o) > main + 0.01) { lines.push(cur); cur = []; used = 0; }
      used += (cur.length ? gap : 0) + ms(o); cur.push(o);
    }
    if (cur.length) lines.push(cur);
    let along = 0;
    const flexA = V ? lay.vf : lay.hf;
    for (const line of lines) {
      const sizes = line.map(ms);
      let total = sizes.reduce((a, b) => a + b, 0) + gap * (line.length - 1), spare = main - total;
      // (UIFlexItem: Grow and Fill share what's spare, Shrink gives back what's over; the layout's own Fill: all of them)
      if (lay.c === 'UIListLayout') {
        const wt = line.map(o => { const f = instMod(o, 'UIFlexItem'); return f ? (f.fm === 'fill' ? 1 : f.fm === 'grow' || f.fm === 'custom' ? f.gr || (f.fm === 'grow' ? 1 : 0) : 0) : flexA === 'fill' ? 1 : 0; });
        const sw = line.map(o => { const f = instMod(o, 'UIFlexItem'); return f ? (f.fm === 'fill' || f.fm === 'shrink' ? 1 : f.fm === 'custom' ? f.sr : 0) : 0; });
        const W1 = wt.reduce((a, b) => a + b, 0), W2 = sw.reduce((a, b) => a + b, 0);
        if (spare > 0 && W1 > 0) { line.forEach((o, i) => { sizes[i] += spare * wt[i] / W1; }); total = main; spare = 0; }
        else if (spare < 0 && W2 > 0) { line.forEach((o, i) => { sizes[i] = Math.max(0, sizes[i] + spare * sw[i] / W2); }); total = main; spare = 0; }
      }
      let start = instAlign(V ? lay.va : lay.ha, Math.max(spare, lay.c === 'UIPageLayout' ? main - sizes[0] : spare)), step = gap;
      if (lay.c === 'UIPageLayout') start = instAlign(V ? lay.va : lay.ha, main - sizes[0]);
      else if (spare > 0 && (flexA === 'sa' || flexA === 'sb' || flexA === 'se')) {
        const n = line.length;
        if (flexA === 'sb' && n > 1) { start = 0; step = gap + spare / (n - 1); }
        else if (flexA === 'sa') { step = gap + spare / n; start = step / 2 - gap / 2; }
        else if (flexA === 'se') { step = gap + spare / (n + 1); start = step - gap; }
      }
      const lineCross = Math.max(...line.map(cs));
      let at = start;
      line.forEach((o, i) => {
        const f = instMod(o, 'UIFlexItem'), ila = f && f.ila !== 'auto' ? f.ila : lay.c === 'UIListLayout' ? lay.ila : 'auto';
        const crossSpace = lines.length > 1 ? lineCross : cross;
        let c = cs(o), off;
        if (ila === 'stretch') { c = crossSpace; off = 0; }
        else if (ila === 'start') off = 0;
        else if (ila === 'center') off = (crossSpace - c) / 2;
        else if (ila === 'end') off = crossSpace - c;
        else off = instAlign(V ? lay.ha : lay.va, crossSpace - c);
        const a = along + off;
        if (V) put(o, C.x + a, C.y + at, c, sizes[i]); else put(o, C.x + at, C.y + a, sizes[i], c);
        at += sizes[i] + step;
      });
      along += lineCross + gap;
    }
    return L;
  }
  if (lay.c === 'UIGridLayout') {
    const cw = instUd([lay.cs[0], lay.cs[1]], C.w, S), ch = instUd([lay.cs[2], lay.cs[3]], C.h, S), px = instUd([lay.cp[0], lay.cp[1]], C.w, S), py = instUd([lay.cp[2], lay.cp[3]], C.h, S);
    const Hz = lay.fd === 'h', n = sorted.length;
    let per = lay.mc > 0 ? lay.mc : Math.max(1, Math.floor((Hz ? C.w + px : C.h + py) / Math.max(1e-6, Hz ? cw + px : ch + py)));
    per = Math.max(1, Math.min(per, n));
    const cols = Hz ? per : Math.ceil(n / per), rows = Hz ? Math.ceil(n / per) : per;
    const gw = cols * cw + (cols - 1) * px, gh = rows * ch + (rows - 1) * py;
    const ox = C.x + instAlign(lay.ha, C.w - gw), oy = C.y + instAlign(lay.va, C.h - gh);
    sorted.forEach((o, i) => {
      let col = Hz ? i % per : Math.floor(i / per), row = Hz ? Math.floor(i / per) : i % per;
      if (lay.sco === 'tr' || lay.sco === 'br') col = cols - 1 - col;
      if (lay.sco === 'bl' || lay.sco === 'br') row = rows - 1 - row;
      put(o, ox + col * (cw + px), oy + row * (ch + py), cw, ch);
    });
    return L;
  }
  // UITableLayout: each one beside it a row (ColumnMajor: a column), the GUI objects in each its cells
  const byRow = lay.ma !== 'col', px = instUd([lay.pad[0], lay.pad[1]], C.w, S), py = instUd([lay.pad[2], lay.pad[3]], C.h, S);
  const cellsOf = r => (r.k || []).filter(o => INST_SCHEMA[o.c] && INST_SCHEMA[o.c].t === 'obj' && o.on !== false);
  const lines = sorted.map(r => ({ r, cells: cellsOf(r) }));
  const nc = Math.max(1, ...lines.map(l => l.cells.length));
  const colW = new Array(nc).fill(0), rowH = lines.map(() => 0);
  lines.forEach((l, i) => {
    const own = Z.get(l.r);
    if (!l.cells.length) rowH[i] = byRow ? own.h : own.w;
    l.cells.forEach((c, j) => { const z = instSize(g, c, C, S, X); colW[j] = Math.max(colW[j], byRow ? z.w : z.h); rowH[i] = Math.max(rowH[i], byRow ? z.h : z.w); });
  });
  const mainLen = byRow ? C.w : C.h, crossLen = byRow ? C.h : C.w, gm = byRow ? px : py, gc = byRow ? py : px;
  if (lay.fec) { const sum = colW.reduce((a, b) => a + b, 0) + gm * (nc - 1), sp = mainLen - sum; if (sp > 0) for (let j = 0; j < nc; j++) colW[j] += sp / nc; }
  if (lay.fer) { const sum = rowH.reduce((a, b) => a + b, 0) + gc * (lines.length - 1), sp = crossLen - sum; if (sp > 0) for (let i = 0; i < rowH.length; i++) rowH[i] += sp / rowH.length; }
  const tw = colW.reduce((a, b) => a + b, 0) + gm * (nc - 1), th = rowH.reduce((a, b) => a + b, 0) + gc * (lines.length - 1);
  const ox = C.x + instAlign(lay.ha, C.w - (byRow ? tw : th)), oy = C.y + instAlign(lay.va, C.h - (byRow ? th : tw));
  let at = 0;
  lines.forEach((l, i) => {
    const rx = byRow ? ox : ox + at, ry = byRow ? oy + at : oy, rw = byRow ? tw : rowH[i], rh = byRow ? rowH[i] : tw;
    put(l.r, rx, ry, rw, rh);
    let c0 = 0;
    l.cells.forEach((c, j) => {
      _instOv.set(c, byRow ? { x: rx + c0, y: ry, w: colW[j], h: rowH[i] } : { x: rx, y: ry + c0, w: rowH[i], h: colW[j] });
      c0 += colW[j] + gm;
    });
    at += rowH[i] + gc;
  });
  return L;
}
/** a rounded box's path (r: its corners) */
function instPath(g, x, y, w, h, r) {
  g.beginPath();
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  if (!(r > 0)) { g.rect(x, y, w, h); return; }
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
  g.closePath();
}
/** a canvas for drawing r (GUI pixels) on its own, at the GUI's resolution: { cv, g } */
function instOffscreen(r, X) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.min(4096, Math.ceil(r.w * X.kx))); cv.height = Math.max(1, Math.min(4096, Math.ceil(r.h * X.ky)));
  const g = cv.getContext('2d');
  g.setTransform(cv.width / Math.max(1e-6, r.w), 0, 0, cv.height / Math.max(1e-6, r.h), -r.x * cv.width / Math.max(1e-6, r.w), -r.y * cv.height / Math.max(1e-6, r.h));
  return { cv, g };
}
/** one GUI object at r, and what's in it */
function instObj(g, o, r, S, X, depth) {
  if (!r) return;
  const S2 = S * (r.own || 1);
  if (X.probe && X.probe.i === o.i) X.probe.r = { x: r.x, y: r.y, w: r.w, h: r.h, rot: o.rot };
  if (!(r.w > 0.01 && r.h > 0.01) && !(o.k && o.k.length)) return;
  const m0 = X.m, clip0 = X.clip, up0 = X.up;
  let hit = null;
  if (o.rot) X.m = instTurn(m0, r, o.rot);
  if (X.hits) { hit = { o, r, m: X.m, clip: clip0, up: up0, S: S2, bars: null }; X.hits.push(hit); X.up = hit; }
  g.save();
  if (o.rot) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; g.translate(cx, cy); g.rotate(o.rot * Math.PI / 180); g.translate(-cx, -cy); }
  const corner = instMod(o, 'UICorner'), rad = corner ? instUd(corner.cr, Math.min(r.w, r.h), S2) : 0;
  const grad = instMod(o, 'UIGradient'), group = o.c === 'CanvasGroup';
  // (a CanvasGroup: it and all in it on a canvas of its own, put down faded as one)
  let cgOff = null, tg = g;
  if (group && r.w >= 1 && r.h >= 1) { cgOff = instOffscreen(r, X); tg = cgOff.g; }
  if (grad && r.w >= 1 && r.h >= 1) {
    const off = instOffscreen(r, X);
    instSelf(off.g, o, r, S2, rad, X);
    instGrad(off, grad, r);
    tg.drawImage(off.cv, r.x, r.y, r.w, r.h);
  } else instSelf(tg, o, r, S2, rad, X);
  // what's in it: cut at its edges (ClipsDescendants; a ScrollingFrame always), a ScrollingFrame's moved by how far it's scrolled
  const clip = o.clip || o.c === 'ScrollingFrame';
  if (clip) { tg.save(); instPath(tg, r.x, r.y, r.w, r.h, rad); tg.clip(); X.clip = { r, m: X.m, up: clip0 }; }
  let CR = r, bars = null;
  if (o.c === 'ScrollingFrame') {
    let cw = instUd([o.cvsz[0], o.cvsz[1]], r.w, S2), ch = instUd([o.cvsz[2], o.cvsz[3]], r.h, S2);
    if (o.acs !== 'n') { const f = instContent(tg, Object.assign({}, o, { c: 'Frame' }), S2, X); if (o.acs.includes('x')) cw = Math.max(cw, f.w); if (o.acs.includes('y')) ch = Math.max(ch, f.h); }
    cw = Math.max(cw, r.w); ch = Math.max(ch, r.h);
    const sx = Math.max(0, Math.min(o.cvp[0] * S2, cw - r.w)), sy = Math.max(0, Math.min(o.cvp[1] * S2, ch - r.h)), st = hit && Guis.st.get(o);
    // (ox, oy: a finger has it pulled past its end: guis.js)
    CR = { x: r.x - sx - (st && st.ox || 0) * S2, y: r.y - sy - (st && st.oy || 0) * S2, w: cw, h: ch };
    bars = { mx: (cw - r.w) / S2, my: (ch - r.h) / S2, v: null, h: null };
    // (its bars: none with ScrollingEnabled off, Roblox's; each as long as what's seen is of the whole)
    if (o.se && o.sbt > 0 && o.sbtr < 1) {
      const t = o.sbt * S2, V = bars.my * S2 > 0.5 && o.sdir !== 'x', H = bars.mx * S2 > 0.5 && o.sdir !== 'y', vl = r.h - (H ? t : 0), hl = r.w - (V ? t : 0);
      if (V && vl > 1) { const th = Math.min(vl, Math.max(t * 1.6, vl * r.h / ch)); bars.v = { x: o.vsp === 'l' ? r.x : r.x + r.w - t, y: r.y, w: t, h: vl, th, ty: r.y + (vl - th) * (sy / (ch - r.h)) }; }
      if (H && hl > 1) { const tw = Math.min(hl, Math.max(t * 1.6, hl * r.w / cw)), x0 = V && o.vsp === 'l' ? r.x + t : r.x; bars.h = { x: x0, y: r.y + r.h - t, w: hl, h: t, tw, tx: x0 + (hl - tw) * (sx / (cw - r.w)) }; }
    }
    if (hit) hit.bars = bars;
  }
  instKids(tg, o, CR, S2, X, depth + 1);
  X.m = m0; X.clip = clip0; X.up = up0;
  if (clip) tg.restore();
  if (bars && (bars.v || bars.h)) {
    const { v, h } = bars;
    tg.globalAlpha = 1 - o.sbtr; tg.fillStyle = o.sbc;
    if (v) { instPath(tg, v.x, v.ty, v.w, v.th, v.w / 2); tg.fill(); }
    if (h) { instPath(tg, h.tx, h.y, h.tw, h.h, h.h / 2); tg.fill(); }
    tg.globalAlpha = 1;
  }
  if (cgOff) {
    if (o.gc !== '#ffffff') { const c = cgOff.g; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = o.gc; c.fillRect(0, 0, cgOff.cv.width, cgOff.cv.height); c.globalCompositeOperation = 'destination-in'; c.restore(); }
    g.globalAlpha = 1 - o.gt;
    g.drawImage(cgOff.cv, r.x, r.y, r.w, r.h);
    g.globalAlpha = 1;
  }
  g.restore();
}
/** an object's own look: its background, border, picture or text, UIStroke */
function instSelf(g, o, r, S, rad, X) {
  // (a button with the pointer on it, or pressed: guis.js)
  const st = X && X.hits ? Guis.st.get(o) : null, dim = st && o.abc ? (st.p && st.h ? 0.52 : st.h || st.p ? 0.7 : 1) : 1;
  if (o.bt < 1) { g.globalAlpha = 1 - o.bt; g.fillStyle = dim < 1 ? instDim(o.bg, dim) : o.bg; instPath(g, r.x, r.y, r.w, r.h, rad); g.fill(); g.globalAlpha = 1; }
  if (o.bs > 0 && o.bt < 1 && !(rad > 0)) {
    const b = o.bs * S, e = o.bm === 'o' ? b / 2 : o.bm === 'i' ? -b / 2 : 0;
    g.globalAlpha = 1 - o.bt; g.strokeStyle = o.bc; g.lineWidth = b; g.lineJoin = 'miter';
    g.strokeRect(r.x - e, r.y - e, r.w + 2 * e, r.h + 2 * e); g.globalAlpha = 1;
  }
  if (INST_IMGS.includes(o.c)) instImage(g, st && st.p && st.h && o.pi !== 'none' ? o.pi : st && st.h && o.hi !== 'none' ? o.hi : o.img, dim < 1 ? Object.assign({}, o, { ic: instDim(o.ic, dim) }) : o, r, S);
  else if (o.c === 'ViewportFrame') View3D.draw(g, o, r, rad);
  else if (o.c === 'VideoFrame') instImage(g, 'play', { ic: '#ffffff', itr: 0.35, stp: 'fit', tls: [1, 0, 1, 0] }, { x: r.x + r.w * 0.35, y: r.y + r.h * 0.35, w: r.w * 0.3, h: r.h * 0.3 }, S);
  const stroke = instMod(o, 'UIStroke'), isText = INST_TEXTS.includes(o.c);
  if (isText) instText(g, o, r, S, stroke && stroke.asm === 'ctx' ? stroke : null, X);
  if (stroke && stroke.th > 0 && stroke.tr < 1 && (stroke.asm === 'border' || !isText)) {
    const t = stroke.th * S;
    g.globalAlpha = 1 - stroke.tr; g.strokeStyle = stroke.col; g.lineWidth = t; g.lineJoin = stroke.lj;
    instPath(g, r.x - t / 2, r.y - t / 2, r.w + t, r.h + t, rad > 0 ? rad + t / 2 : 0); g.stroke(); g.globalAlpha = 1;
  }
}
/** a UIGradient on what's drawn on off (r: where): its colours multiplied in, its transparency taken out, along Rotation */
function instGrad(off, gr, r) {
  const c = off.g, a = gr.rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const cx = r.x + r.w / 2 + gr.off[0] * r.w, cy = r.y + r.h / 2 + gr.off[1] * r.h, hl = Math.abs(ca) * r.w / 2 + Math.abs(sa) * r.h / 2;
  const line = () => c.createLinearGradient(cx - ca * hl, cy - sa * hl, cx + ca * hl, cy + sa * hl);
  if (gr.cs.some(e => e[1] !== '#ffffff')) {
    const mask = document.createElement('canvas');
    mask.width = off.cv.width; mask.height = off.cv.height;
    mask.getContext('2d').drawImage(off.cv, 0, 0);
    const lg = line();
    for (const [t, col] of gr.cs) lg.addColorStop(t, col);
    c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = lg; c.fillRect(r.x, r.y, r.w, r.h);
    c.globalCompositeOperation = 'destination-in'; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(mask, 0, 0); c.restore();
  }
  if (gr.ns.some(e => e[1] > 0)) {
    const lg = line();
    for (const [t, v] of gr.ns) lg.addColorStop(t, `rgba(0,0,0,${1 - v})`);
    c.save(); c.globalCompositeOperation = 'destination-in'; c.fillStyle = lg; c.fillRect(r.x, r.y, r.w, r.h); c.restore();
  }
}
/** one of the game's pictures (INST_IMAGES) in r as ScaleType says, ImageColor3, ImageTransparency */
function instImage(g, name, o, r, S) {
  if (o.itr >= 1 || !(r.w > 0 && r.h > 0)) return;
  if (/^[a-f0-9]{16}$/.test(name)) { instUpload(g, name, o, r, S); return; }
  const d = INST_IMAGES[name];
  if (!d) return;
  const p = instImage.cache[name] || (instImage.cache[name] = new Path2D(d));
  g.save();
  g.globalAlpha *= 1 - o.itr; g.fillStyle = o.ic;
  g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
  const one = (x, y, w, h) => { g.save(); g.translate(x, y); g.scale(w / 24, h / 24); g.fill(p); g.restore(); };
  if (o.stp === 'fit' || o.stp === 'crop') {
    const s = o.stp === 'fit' ? Math.min(r.w, r.h) : Math.max(r.w, r.h);
    one(r.x + (r.w - s) / 2, r.y + (r.h - s) / 2, s, s);
  } else if (o.stp === 'tile') {
    const tw = Math.max(2, instUd([o.tls[0], o.tls[1]], r.w, S)), th = Math.max(2, instUd([o.tls[2], o.tls[3]], r.h, S));
    for (let y = r.y, n = 0; y < r.y + r.h && n < 4000; y += th) for (let x = r.x; x < r.x + r.w && n < 4000; x += tw, n++) one(x, y, tw, th);
  } else one(r.x, r.y, r.w, r.h);
  g.restore();
}
instImage.cache = {};
/** an uploaded picture (Inst.image: drawn once it's loaded) in r, as instImage: tinted by ImageColor3 (multiplied, its own
    see-through kept), ImageRectOffset / ImageRectSize its part of it */
function instUpload(g, id, o, r, S) {
  const im = Inst.image(id);
  if (!im) return;
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  if (!(iw > 0 && ih > 0)) return;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (o.rsz && o.rsz[0] > 0 && o.rsz[1] > 0) { sx = Math.min(iw - 1, o.rof[0]); sy = Math.min(ih - 1, o.rof[1]); sw = Math.min(iw - sx, o.rsz[0]); sh = Math.min(ih - sy, o.rsz[1]); }
  let src = im;
  if ((o.ic || '#ffffff').toLowerCase() !== '#ffffff') {
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const x = c.getContext('2d');
    x.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = o.ic; x.fillRect(0, 0, sw, sh);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    src = c; sx = 0; sy = 0;
  }
  g.save();
  g.globalAlpha *= 1 - o.itr;
  g.imageSmoothingEnabled = o.rsm !== 'pixelated';
  g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
  if (o.stp === 'fit' || o.stp === 'crop') {
    const k = o.stp === 'fit' ? Math.min(r.w / sw, r.h / sh) : Math.max(r.w / sw, r.h / sh), w = sw * k, h = sh * k;
    g.drawImage(src, sx, sy, sw, sh, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
  } else if (o.stp === 'tile') {
    const tw = Math.max(2, instUd([o.tls[0], o.tls[1]], r.w, S)), th = Math.max(2, instUd([o.tls[2], o.tls[3]], r.h, S));
    for (let y = r.y, n = 0; y < r.y + r.h && n < 4000; y += th) for (let x = r.x; x < r.x + r.w && n < 4000; x += tw, n++) g.drawImage(src, sx, sy, sw, sh, x, y, tw, th);
  } else g.drawImage(src, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
  g.restore();
}

// ---------------------------------------------------------------- text (TextScaled, TextSize, wrapping, RichText...)
/** RichText's tags as runs of text, each with its own look: [{ t, b, i, u, s, col, size, face, stroke, mark, up }] */
function instRich(text) {
  const runs = [], st = [{}];
  const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
  const attr = (s, k) => { const m = new RegExp(k + '\\s*=\\s*["\']([^"\']*)["\']', 'i').exec(s); return m ? m[1] : null; };
  const col = s => {
    if (!s) return null;
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(s);
    return m ? `rgb(${m[1]},${m[2]},${m[3]})` : null;
  };
  const re = /<!--[\s\S]*?-->|<\/?([a-z]+)([^>]*)>/gi;
  let at = 0, m;
  const push = t => { if (t) runs.push(Object.assign({ t: ent(t) }, st[st.length - 1])); };
  while ((m = re.exec(text))) {
    push(text.slice(at, m.index));
    at = re.lastIndex;
    if (!m[1]) continue;
    const tag = m[1].toLowerCase(), close = m[0][1] === '/', top = st[st.length - 1];
    if (tag === 'br') { runs.push(Object.assign({ t: '\n' }, top)); continue; }
    if (close) { if (st.length > 1) st.pop(); continue; }
    const n = Object.assign({}, top), a = m[2];
    if (tag === 'b') n.b = true;
    else if (tag === 'i') n.i = true;
    else if (tag === 'u') n.u = true;
    else if (tag === 's') n.s = true;
    else if (tag === 'uc' || tag === 'uppercase') n.up = true;
    else if (tag === 'font') {
      const c = col(attr(a, 'color')), sz = parseFloat(attr(a, 'size')), w = attr(a, 'weight'), tr = parseFloat(attr(a, 'transparency'));
      if (c) n.col = c;
      if (sz > 0) n.size = Math.min(200, sz);
      if (w && /bold|heavy|black|semibold|[6-9]00/i.test(w)) n.b = true;
      if (tr >= 0 && tr <= 1) n.tr = tr;
    } else if (tag === 'stroke') n.stroke = { col: col(attr(a, 'color')) || '#000000', th: Math.min(20, parseFloat(attr(a, 'thickness')) || 1), tr: Math.max(0, Math.min(1, parseFloat(attr(a, 'transparency')) || 0)) };
    else if (tag === 'mark') n.mark = { col: col(attr(a, 'color')) || '#ffff00', tr: Math.max(0, Math.min(1, parseFloat(attr(a, 'transparency')) || 0)) };
    st.push(n);
  }
  push(text.slice(at));
  for (const r of runs) if (r.up) r.t = r.t.toUpperCase();
  return runs;
}
/** a text object's runs (RichText's, or one plain one), MaxVisibleGraphemes kept to; TextBox: its placeholder when empty */
function instRuns(o, raw) {
  let runs;
  if (o.c === 'TextBox' && !o.t) runs = o.ph ? [{ t: o.ph, col: o.phc }] : [];
  else if (raw) return [{ t: o.t }];          // (being typed in: RichText's tags as they're typed)
  else runs = o.rt ? instRich(o.t) : [{ t: o.t }];
  if (o.mvg >= 0) {
    let left = o.mvg;
    runs = runs.map(r => { const ch = Array.from(r.t), t = ch.slice(0, Math.max(0, left)).join(''); left -= ch.length; return Object.assign({}, r, { t }); }).filter(r => r.t);
  }
  return runs;
}
const instFont = (o, s, r) => {
  const w = (r && r.b) || o.b ? 700 : 500, fam = INST_FONTS[o.f] || INST_FONTS.fredoka;
  instFontAsk(w, fam);
  return `${(r && r.i) || o.it ? 'italic ' : ''}${w} ${s}px ${fam}`;
};
/** a font asked for the first time a sign's drawn in it (a canvas doesn't wait for one: it'd stay in the stand-in), the signs
    drawn again once it's come */
const INST_FONT_ASKED = new Set();
function instFontAsk(w, fam) {
  const k = w + fam;
  if (INST_FONT_ASKED.has(k) || !document.fonts || !document.fonts.load) return;
  INST_FONT_ASKED.add(k);
  const f = `${w} 20px ${fam.split(',')[0]}`;
  if (document.fonts.check(f)) return;
  document.fonts.load(f).then(l => { if (l.length) Inst.fontsCame(); }, () => { /* (not to be had: the stand-in stays) */ });
}
/** runs in lines no wider than maxW (wrap: at the spaces; a word wider than it on its own, by letters unless strict: then
    null) at base size s: [{ toks: [{ t, r, w, s, i (which letter of it all it starts at) }], w, h, i }]. keep: the spaces at a
    line's end count (one being typed in) */
function instLines(g, o, runs, s, maxW, wrap, strict, keep) {
  const lines = [], lh = k => k * 1.14 * o.lh;
  let line = { toks: [], w: 0, h: lh(s), i: 0 }, at = 0;
  const flush = i => { while (!keep && line.toks.length && /^\s+$/.test(line.toks[line.toks.length - 1].t)) { line.w -= line.toks.pop().w; } lines.push(line); line = { toks: [], w: 0, h: lh(s), i }; };
  for (const r of runs) {
    const size = r.size || s;
    g.font = instFont(o, size, r);
    for (const part of r.t.split(/(\n|\s+)/)) {
      if (!part) continue;
      const i0 = at;
      at += part.length;
      if (part === '\n') { flush(at); continue; }
      const w = g.measureText(part).width, sp = /^\s+$/.test(part);
      if (sp && !line.toks.length && lines.length && wrap) continue;
      if (wrap && !sp && line.w + w > maxW + 0.01 && line.toks.length) flush(i0);
      if (wrap && !sp && w > maxW + 0.01) {
        if (strict) return null;
        let cur = '', ci = i0;
        for (const ch of Array.from(part)) {
          const t = cur + ch;
          if (g.measureText(t).width > maxW && cur) { line.toks.push({ t: cur, r, w: g.measureText(cur).width, s: size, i: ci }); line.w += g.measureText(cur).width; line.h = Math.max(line.h, lh(size)); ci += cur.length; flush(ci); cur = ch; } else cur = t;
        }
        if (cur) { const cw = g.measureText(cur).width; line.toks.push({ t: cur, r, w: cw, s: size, i: ci }); line.w += cw; line.h = Math.max(line.h, lh(size)); }
        continue;
      }
      line.toks.push({ t: part, r, w, s: size, i: i0 }); line.w += w; line.h = Math.max(line.h, lh(size));
    }
  }
  if (line.toks.length || !lines.length || keep) flush(at);
  return lines;
}
/** the text's size: TextScaled the biggest that fits (UITextSizeConstraint's least and most), else TextSize */
function instTextSize(g, o, runs, w, h, S, pad, keep) {
  if (!o.ts) return { s: o.tsz * S, lines: instLines(g, o, runs, o.tsz * S, w, o.tw, false, keep) };
  const c = instMod(o, 'UITextSizeConstraint'), mn = c ? c.mn * S : 1, mx = Math.min(c ? c.mx * S : Infinity, 100 * S);
  const maxW = Math.max(1, w - pad * 2);
  let lo = Math.max(1, Math.ceil(mn)), hi = Math.max(lo, Math.floor(Math.min(mx, h * 0.86))), best = null;
  while (lo <= hi) {
    const s = (lo + hi) >> 1, lines = instLines(g, o, runs, s, maxW, o.tw, true, keep);
    if (lines && lines.reduce((a, l) => a + l.h, 0) <= h * 0.94 && (o.tw || lines.every(l => l.w <= maxW + 0.5))) { best = { s, lines }; lo = s + 1; } else hi = s - 1;
  }
  return best || { s: Math.max(1, mn), lines: instLines(g, o, runs, Math.max(1, mn), maxW, o.tw, false, keep) };
}
/** AutomaticSize's: the text's own size at its TextSize, on one line or wrapped at its own breaks */
function instTextMeasure(g, o, S) {
  const lines = instLines(g, o, instRuns(o), o.tsz * S, Infinity, false, false);
  return { w: Math.max(0, ...lines.map(l => l.w)), h: lines.reduce((a, l) => a + l.h, 0) };
}
/** a TextLabel's (TextButton's, TextBox's) text in r. ctx: a UIStroke round its letters (Contextual) */
function instText(g, o, r, S, ctx, X) {
  const T = X && X.hits && Guis.typing && Guis.typing.o === o ? Guis.typing : null;          // (typed in now: guis.js)
  const runs = instRuns(o, !!T);
  const probe = X && X.probe && X.probe.i === o.i ? X.probe : null;
  if (probe) probe.content = runs.map(x => x.t).join('');
  const pad = o.ts ? Math.min(r.w * 0.04, r.h * 0.25) : 0;
  const caret = (x, cy, s) => { if (!T || !T.on) return; g.globalAlpha = 1 - o.tt; g.fillStyle = o.tc; g.fillRect(x - Math.max(1, s * 0.06) / 2, cy - s * 0.56, Math.max(1, s * 0.06), s * 1.12); g.globalAlpha = 1; };
  if (T && !o.t) {          // (nothing in it yet: the caret where the first letter goes)
    const s = o.ts ? Math.min(100 * S, r.h * 0.75) : o.tsz * S;
    caret(o.xa === 'l' ? r.x + pad + s * 0.06 : o.xa === 'r' ? r.x + r.w - pad : r.x + r.w / 2, o.ya === 't' ? r.y + s * 0.57 : o.ya === 'b' ? r.y + r.h - s * 0.57 : r.y + r.h / 2, s);
  }
  if (!runs.length || (!T && !runs.some(x => x.t.trim()))) { if (probe) { probe.bounds = [0, 0]; probe.fits = true; } return; }
  const { s: base, lines } = instTextSize(g, o, runs, r.w, r.h, S, pad, !!T && !!o.t);
  const maxW = Math.max(1, r.w - pad * 2), totalH = () => lines.reduce((a, l) => a + l.h, 0);
  const fits = totalH() <= r.h + 0.5 && lines.every(l => l.w <= maxW + 0.5);
  if (probe) { probe.bounds = [Math.max(...lines.map(l => l.w)), totalH()]; probe.fits = fits; }
  // (TextTruncate: what doesn't fit ends in …, at a letter (AtEnd) or a word (SplitWord))
  if (o.tr !== 'n' && !fits && !T) {
    while (lines.length > 1 && totalH() > r.h + 0.5) lines.pop();
    const last = lines[lines.length - 1];
    if (last) {
      const all = last.toks.map(t => t.t).join(''), ell = '…';
      g.font = instFont(o, last.toks[0] ? last.toks[0].s : o.tsz * S, last.toks[0] && last.toks[0].r);
      let t = all;
      if (g.measureText(t).width > maxW || lines.length < instTextSize(g, o, runs, r.w, Infinity, S, pad).lines.length) {
        if (o.tr === 'w') { const words = all.split(' '); while (words.length > 1 && g.measureText(words.join(' ') + ell).width > maxW) words.pop(); t = words.join(' ') + ell; }
        else { const ch = Array.from(all); while (ch.length && g.measureText(ch.join('') + ell).width > maxW) ch.pop(); t = ch.join('') + ell; }
        const t0 = last.toks[0];
        last.toks = [{ t, r: t0 ? t0.r : {}, w: g.measureText(t).width, s: t0 ? t0.s : o.tsz * S }];
        last.w = last.toks[0].w;
      }
    }
  }
  const H = totalH();
  let y = r.y + (o.ya === 't' ? 0 : o.ya === 'b' ? r.h - H : (r.h - H) / 2);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const alpha = 1 - o.tt, cl = T && o.t ? lines.reduce((a, l, i) => (l.i <= T.b ? i : a), 0) : -1;
  for (let n = 0; n < lines.length; n++) {
    const l = lines[n];
    let x = o.xa === 'l' ? r.x + pad : o.xa === 'r' ? r.x + r.w - pad - l.w : r.x + (r.w - l.w) / 2, cx = x;
    const cy = y + l.h / 2 + l.h * 0.035;
    for (const t of l.toks) {
      const R = t.r || {};
      g.font = instFont(o, t.s, R);
      if (T && o.t) {
        const to = k => x + (k <= t.i ? 0 : k >= t.i + t.t.length ? t.w : g.measureText(t.t.slice(0, k - t.i)).width);
        if (T.a < T.b && T.b > t.i && T.a < t.i + t.t.length) { g.globalAlpha = 0.45; g.fillStyle = '#2f7bff'; g.fillRect(to(T.a), y, to(T.b) - to(T.a), l.h); }
        if (T.b >= t.i) cx = to(T.b);
      }
      if (R.mark && R.mark.tr < 1) { g.globalAlpha = 1 - R.mark.tr; g.fillStyle = R.mark.col; g.fillRect(x, y, t.w, l.h); }
      if (!/^\s+$/.test(t.t)) {
        if (ctx && ctx.th > 0 && ctx.tr < 1) { g.globalAlpha = (1 - ctx.tr) * alpha; g.lineJoin = ctx.lj; g.lineWidth = ctx.th * S * 2; g.strokeStyle = ctx.col; g.strokeText(t.t, x, cy); }
        if (R.stroke && R.stroke.tr < 1) { g.globalAlpha = (1 - R.stroke.tr) * alpha; g.lineJoin = 'round'; g.lineWidth = R.stroke.th * S * 2; g.strokeStyle = R.stroke.col; g.strokeText(t.t, x, cy); }
        else if (o.st < 1) { g.globalAlpha = (1 - o.st) * alpha; g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, t.s * 0.08); g.strokeStyle = o.sc; g.strokeText(t.t, x, cy); }
      }
      g.globalAlpha = alpha * (R.tr !== undefined ? 1 - R.tr : 1);
      g.fillStyle = R.col || o.tc;
      g.fillText(t.t, x, cy);
      if (R.u || R.s) { const th = Math.max(1, t.s * 0.07); g.fillRect(x, R.u ? cy + t.s * 0.42 : cy - th / 2, t.w, th); }
      x += t.w;
    }
    if (n === cl) caret(cx, cy, l.toks[0] ? l.toks[0].s : base);
    y += l.h;
  }
  g.globalAlpha = 1;
}

const _iv = new THREE.Vector3(), _iw = new THREE.Vector3(), _iq = new THREE.Quaternion(), _ie = new THREE.Euler(), _iOne = new THREE.Vector3(1, 1, 1), _ip = new THREE.Vector3(), _iUp = new THREE.Vector3(0, 1, 0);
/** does what's on a part's face take the shadows other parts throw on it: as the part itself does (world.js) */
function instShaded(b) { return b[7] !== 'neon' && b[7] !== 'ceilLight' && b[7] !== 'field'; }
/** a face of a part that isn't a box (a Wedge, a CornerWedge, a Ball, a Cylinder) as Roblox lays a Texture, a Decal or a
    SurfaceGui on it (their ask, 2026-12-22: "in any part the texture should work"; it was a flat square on the box round
    the part): the part's own surface that looks that way, in its own frame. A Wedge's Top and Front are its slope, its
    sides triangles; a Ball's is the sixth of it on that side (as Roblox's: measured round the ball, so it isn't stretched at
    its edges), a Cylinder's its end or half its round side. { tris: [[[p, n, s, t (how far along its across and up)] x 3]...],
    r, u (its across and up), s0, s1, t0, t1 (how far it reaches along them) }; null: a box (a plane, as before); 'none': the
    shape has no face that way (a Wedge's thin end) */
function instFaceOf(b, key) {
  const pr = b[12] && typeof b[12] === 'object' ? b[12] : null, sh = pr && (pr.s === 'ball' || pr.s === 'cyl' || pr.s === 'cw') ? pr.s : null, rise = typeof b[9] === 'string' && b[9] ? b[9] : null;
  if ((!sh && !rise) || typeof World === 'undefined' || !World.shapeFaces) return null;
  const F = INST_FACES[key] || INST_FACES.F, n = F.n;
  const faces = sh ? World.shapeFaces(b[3], b[4], b[5], sh) : World.rampFaces(b[3], b[4], b[5], rise);
  const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], nrm = a => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const off = (a, o) => { const d = dot(a, o); return [a[0] - d * o[0], a[1] - d * o[1], a[2] - d * o[2]]; };
  const curved = sh === 'ball' || (sh === 'cyl' && Math.abs(n[0]) < 0.5);
  let sel, r, u, sAt = null, tAt = null;
  if (sh === 'ball') {
    const R = Math.min(b[3], b[4], b[5]) / 2;
    sel = faces.filter(f => f[6] === (INST_FACES[key] ? key : 'F')); r = F.r; u = F.u;
    sAt = p => R * Math.atan2(dot(p, r), dot(p, n)); tAt = p => R * Math.atan2(dot(p, u), dot(p, n));
  } else if (curved) { sel = faces.filter(f => f[4] && dot(nrm(f[0]), n) > 1e-3); r = F.r; u = F.u; }
  else {
    let best = -2, nf = null;
    for (const f of faces) { if (f[4]) continue; const d = dot(nrm(f[0]), n); if (d > best + 1e-6) { best = d; nf = nrm(f[0]); } }
    if (!nf || best < 0.05) return 'none';
    sel = faces.filter(f => !f[4] && dot(nrm(f[0]), nf) > 0.999);
    // (its across and up: the face's own laid onto it, so a slope's picture runs up the slope, not stretched)
    r = off(F.r, nf); if (Math.hypot(r[0], r[1], r[2]) < 0.2) r = cross(F.u, nf); r = nrm(r);
    u = off(off(F.u, nf), r); if (Math.hypot(u[0], u[1], u[2]) < 0.2) u = cross(nf, r); u = nrm(u);
  }
  if (!sAt) { sAt = p => dot(p, r); tAt = p => dot(p, u); }
  const tris = [];
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const f of sel) {
    const vs = f[1], fn = nrm(f[0]), vn = i => (f[4] ? f[4][i] : fn);
    for (const [a, c, d] of [[0, 1, 2], [0, 2, 3]]) {
      const A = vs[a], B = vs[c], D = vs[d];
      if (!A || !B || !D) continue;
      const cr = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [D[0] - A[0], D[1] - A[1], D[2] - A[2]]);
      if (Math.hypot(cr[0], cr[1], cr[2]) < 1e-10) continue;          // (a triangle's quad's fourth corner: the same as one)
      const t = [[A, vn(a), sAt(A), tAt(A)], [B, vn(c), sAt(B), tAt(B)], [D, vn(d), sAt(D), tAt(D)]];
      if (dot(cr, fn) < 0) t.reverse();                                // (counterclockwise from outside)
      tris.push(t);
      for (const [, , s, tt] of t) { if (s < s0) s0 = s; if (s > s1) s1 = s; if (tt < t0) t0 = tt; if (tt > t1) t1 = tt; }
    }
  }
  if (!tris.length || !(s1 - s0 > 1e-4 && t1 - t0 > 1e-4)) return 'none';
  return { tris, r, u, s0, s1, t0, t1 };
}
/** such a face's geometry, pushed out e along it, its picture laid by uv(dl, dt): how far a corner is from its left and its top */
function instFaceGeo(fc, e, uv) {
  const N = fc.tris.length, pos = new Float32Array(N * 9), nor = new Float32Array(N * 9), uvs = new Float32Array(N * 6);
  fc.tris.forEach((t, i) => t.forEach(([p, nn, s, tt], j) => {
    pos[i * 9 + j * 3] = p[0] + nn[0] * e; pos[i * 9 + j * 3 + 1] = p[1] + nn[1] * e; pos[i * 9 + j * 3 + 2] = p[2] + nn[2] * e;
    nor[i * 9 + j * 3] = nn[0]; nor[i * 9 + j * 3 + 1] = nn[1]; nor[i * 9 + j * 3 + 2] = nn[2];
    const q = uv(s - fc.s0, fc.t1 - tt);
    uvs[i * 6 + j * 2] = q[0]; uvs[i * 6 + j * 2 + 1] = q[1];
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.computeBoundingSphere();
  return g;
}
/** an Attachment's point in the world: its Position in the frame of what it's in (that at pos, turned q) */
function instAttPos(k, pos, q, out) {
  const p = Array.isArray(k.pos) ? k.pos : [0, 0, 0];
  return out.set(p[0], p[1], p[2]).applyQuaternion(q).add(pos);
}
/** a part's rotation (its Orientation, Roblox's order: y, then x, then z) */
function instQuat(o, q) {
  q = q || new THREE.Quaternion();
  const D = Math.PI / 180;
  return Array.isArray(o) ? q.setFromEuler(_ie.set(o[0] * D, o[1] * D, o[2] * D, 'YXZ')) : q.identity();
}

const Inst = {
  objs: [],             // what's built for the map now (three.js objects in its group)
  prompts: [],          // { k (the ProximityPrompt), b (its part), c (its part's middle), q (its turn), armed (a touch one: out of it since), body (its part's, falling: physics.js) }
  doors: [],            // RangeDoors: { b, c, q, armed }
  qpads: [],            // QueuePads (lobby.js plays them): { b, c, q, body, mode, team, link (its QueueScreen's qi) }
  qscreens: [],         // QueueScreens: { b, c, qi, look, mesh, canvas, tex }
  bills: [],            // BillboardGuis with a Max Distance: { o, far }
  guis: [],             // SurfaceGuis and BillboardGuis to be worked (guis.js): { gui, m (its mesh), e (its picture: texFor), top }
  screens: [],          // the ScreenGuis as last drawn, the front one last: { screen: true, gui, y0, hits, works, modal }
  tex: new Map(),       // drawn GUIs: key -> { tex, canvas, draw, used }
  ups: new Map(),       // the ProximityPrompts up now: k -> { k, pr, hold (s its key's been held), holding, needUp (till it's let go of), fired, tap (a finger on it), ask (a script's hold), el... (prompts.js) }
  rel: [], tickF: -1,   // those used whose key isn't let go of yet though they've gone; the frame of the last tick
  loose: [],            // the Attachments that are in no part (instLoose), as built: { of, grp, i (which Rig's: they go with it), id (its id), limb (on which part of it) }

  init() {
    // (the fonts the signs use may come after the map's drawn: drawn again then)
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => this.fontsCame());
    addEventListener('resize', () => { this.screenDirty = true; });
    Guis.init();
  },

  /** a font's come (instFontAsk): every sign drawn again, once a frame however many came */
  fontsCame() {
    if (this.fontT) return;
    this.fontT = requestAnimationFrame(() => { this.fontT = 0; for (const e of this.tex.values()) { e.draw(); e.tex.needsUpdate = true; } this.screenDirty = true; });
  },

  // ---------------------------------------------------------------- built with the map (World.setBoxes)
  clear() {
    for (const o of this.objs) this.trash(o);
    this.objs = []; this.prompts = []; this.bills = []; this.doors = []; this.qpads = []; this.qscreens = []; this.guis = [];
    this.dropLoose();
    this.stop();
  },
  trash(o) {
    if (o.parent) o.parent.remove(o);
    if (o.geometry) o.geometry.dispose();
    if (o.userData.ownTex && o.material.map) { const t = o.material.map; for (const e of this.imgs.values()) e.users.delete(t); t.dispose(); }
    if (o.userData.qtex && o.material.map) o.material.map.dispose();
    if (o.material) o.material.dispose();
  },
  /** o, in the map now: whose it is (of) kept with it, so one part's can be taken out by themselves (drop) */
  of: null,
  keep(o, into) { into.add(o); o.userData.of = this.of; this.objs.push(o); },
  /** all that was built for one (of: buildPart's), gone: a script's changed it, and it's built again (rbx_game.js) */
  drop(of) {
    this.objs = this.objs.filter(o => o.userData.of !== of || (this.trash(o), false));
    for (const g of this.guis) if (g.of === of && g.e.key) { this.tex.delete(g.e.key); g.e.tex.dispose(); }
    for (const k of ['prompts', 'doors', 'qpads', 'qscreens', 'bills', 'guis']) if (this[k].some(x => x.of === of)) this[k] = this[k].filter(x => x.of !== of);
    Lighting.dropLights(of);
  },
  /** every part's objects, drawn (boxes: the map's parts, as World.setBoxes has them; bodyOf(b): a falling part's body,
      whose objects go with it: physics.js; loose: instLoose's, on and own the parts themselves) */
  build(boxes, group, bodyOf, loose) {
    this.clear();
    for (const e of this.tex.values()) e.used = false;
    for (const b of boxes) this.buildPart(b, group, bodyOf ? bodyOf(b) : null);
    for (const l of loose || []) {
      const L = { of: l.b, i: l.rig, id: l.of, limb: l.limb };
      let body = l.on && bodyOf ? bodyOf(l.on) : null;
      if (l.rig !== undefined) { body = L; L.grp = new THREE.Group(); L.grp.visible = false; group.add(L.grp); }
      this.buildPart(l.b, group, body, null, l.b, l.own);
      this.loose.push(L);
    }
    for (const [key, e] of this.tex) if (!e.used) { e.tex.dispose(); this.tex.delete(key); }
    for (const s of this.qscreens) this.drawQueue(s);          // (their QueuePads known now: what each shows)
    if (G.state === 'lobby' && typeof Lobby !== 'undefined' && Lobby.pads) Lobby.mapChanged();
  },
  /** those of no part, gone: a map's scripts draw them themselves (rbx_game.js), or the map's built again */
  dropLoose() { for (const L of this.loose) { this.drop(L.of); if (L.grp && L.grp.parent) L.grp.parent.remove(L.grp); } this.loose = []; },
  /** each frame, what's on the Rigs goes with them (rigs.js; in the Map Studio, those it draws): from where the map has them (one part of one: where
      its Motor6Ds hold that) to where they're drawn */
  ride() {
    const ed = typeof Studio !== 'undefined' && Studio.on && !Studio.testing;
    for (const L of this.loose) {
      if (!L.grp) continue;
      const r = ed ? Studio.rigViews.get(L.id) : null, a = ed ? r && r.a : Rigs.list.find(x => x.rigI === L.i), b = L.of;
      if (!(L.grp.visible = !!a && (ed || a.alive))) continue;
      Rigs.limbAt(a, L.limb, L.grp.position, L.grp.quaternion);
      L.grp.quaternion.multiply(instQuat(b[11], _iq).invert());
      L.grp.position.sub(_iv.set(b[0], b[1], b[2]).applyQuaternion(L.grp.quaternion));
    }
  },
  /** list: its objects as a map's scripts have them (rbx_game.js: every property there, changed as they go), not the map's own;
      of: whose they are, for drop; own: the parts that don't hide its prompts (its Model's), or what gives them */
  buildPart(b, group, body, list, of, own) {
    const pr = (b && b[12]) || (list ? {} : null);
    if (!pr || typeof pr !== 'object') return;
    this.of = of || b; this.own = own || null;
    const pos = new THREE.Vector3(b[0], b[1], b[2]), q = instQuat(b[11]), into = body ? body.grp : group;
    // (a RangeDoor (their ask, 2026-12-21: "Range Door shouldnt be activate by the proximityprompt it should be a new type of
    // part like ClassName == RangeDoor"): walked into, the Shooting Range)
    if (pr.cn === 'RangeDoor') this.doors.push({ of: this.of, b, c: pos.clone(), q: q.clone(), armed: true, body });
    // (a QueuePad, a QueueScreen (their ask, 2026-12-21: "add QueuePad in the map studio and the queue screen which creator
    // can link the queue pad to the screen and adjust the gamemode"): stood on in the lobby, it queues for its GameMode on
    // its Team's side (lobby.js); a screen shows who's on the pad linked to it)
    else if (pr.cn === 'QueuePad') this.qpads.push({ of: this.of, b, c: pos.clone(), q: q.clone(), body, mode: typeof stationOf === 'function' && stationOf(pr.qm) && pr.qm !== 'ffa' ? pr.qm : '1v1', team: pr.qt | 0, link: typeof pr.qs === 'string' ? pr.qs : '' });
    else if (pr.cn === 'QueueScreen') this.addQueueScreen(b, pr, pos, q, into);
    if (!list && Array.isArray(pr.k) && pr.k.length) list = instCleanList(pr.k);
    if (list && list.length) this.buildKids(b, list, pos, q, into, body, pos);
  },
  /** a part's objects (list), at = where they are: its middle, or an Attachment's point (aq: that one's turn) */
  buildKids(b, list, pos, q, into, body, at, aq) {
    for (const k of list) {
      if (k.c === 'Attachment') {
        // (one in another goes by that one)
        const p2 = instAttPos(k, at, aq || q, new THREE.Vector3());
        if (k.vis) this.addAttBall(p2, into);
        if (Array.isArray(k.k)) this.buildKids(b, k.k, pos, q, into, body, p2, (aq || q).clone().multiply(instQuat(k.ori)));
        continue;
      }
      if (k.k && (INST_SCRIPTS.includes(k.c) || k.c === 'Configuration')) { const l = instAtts(k.k); if (l.length) this.buildKids(b, l, pos, q, into, body, at, aq); continue; }
      if (k.on === false) continue;
      if (k.c === 'SurfaceGui') this.addSurface(b, k, pos, q, into);
      else if (k.c === 'BillboardGui') this.addBillboard(k, at, into);
      else if (k.c === 'ProximityPrompt') this.prompts.push({ of: this.of, k, b, c: at.clone(), pc: pos.clone(), q: q.clone(), body, own: this.own });
      else if (k.c === 'Texture' || k.c === 'Decal') this.addDecal(b, k, pos, q, into);
      else if (INST_LIT[k.c] !== undefined && k.br > 0 && k.rg > 0) this.addLight(b, k, pos, q, into, body, at, aq);
    }
  },
  /** a PointLight, SpotLight or SurfaceLight, for lighting.js to shine: from its part's middle, a SpotLight from the middle of
      its Face and a SurfaceLight from the whole of it; in an Attachment, from there, its Face that way in the attachment's own
      frame (a SurfaceLight there is a SpotLight, as Roblox's) */
  addLight(b, k, pos, q, into, body, at, aq) {
    const o = new THREE.Object3D(), ty = INST_LIT[k.c], l = { o, ty: aq && ty === 2 ? 1 : ty, col: new THREE.Color(k.col), br: k.br, rg: k.rg, an: k.an || 0, w: 0, h: 0, sh: !!k.sh, moves: !!body, of: this.of, k };
    o.position.copy(at);
    if (ty) {
      const F = INST_FACES[k.face] || INST_FACES.F, n = new THREE.Vector3(...F.n), u = new THREE.Vector3(...F.u), z = n.clone().negate();
      o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, z), u, z));
      if (aq) o.quaternion.premultiply(aq);
      else {
        o.quaternion.premultiply(q);
        o.position.addScaledVector(n.applyQuaternion(q), Math.abs(F.n[0]) * b[3] / 2 + Math.abs(F.n[1]) * b[4] / 2 + Math.abs(F.n[2]) * b[5] / 2 + 0.01);
        if (ty === 2) { l.w = b[F.w] / 2; l.h = b[F.h] / 2; }
      }
    }
    this.keep(o, into);
    Lighting.add(l);
  },
  /** a QueueScreen's picture on its Face (as a SurfaceGui is: drawn as the lobby's screens always were, lobby.js paintScreen) */
  addQueueScreen(b, pr, pos, q, into) {
    const F = INST_FACES[pr.qf] || INST_FACES.F, w = b[F.w], h = b[F.h];
    if (!(w > 0.05 && h > 0.05)) return;
    const ppu = Math.min(100, 1024 / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.max(8, Math.round(w * ppu)); cv.height = Math.max(8, Math.round(h * ppu));
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const n = F.n, half = [b[3] / 2 + 0.012, b[4] / 2 + 0.012, b[5] / 2 + 0.012];
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...F.r), new THREE.Vector3(...F.u), new THREE.Vector3(...n)).setPosition(n[0] * half[0], n[1] * half[1], n[2] * half[2]);
    new THREE.Matrix4().compose(pos, q, _iOne).multiply(basis).decompose(m.position, m.quaternion, m.scale);
    m.userData.qtex = true; m.userData.inst = 'QueueScreen';
    const hex = x => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : '');
    this.qscreens.push({ of: this.of, b, c: pos.clone(), qi: typeof pr.qi === 'string' ? pr.qi : '', look: { bg: hex(pr.qb) || '#0c1526', tc: hex(pr.qc) || '#ffffff', ac: hex(pr.qa), grid: pr.qg !== 0 }, mesh: m, canvas: cv, tex });
    this.keep(m, into);
  },
  /** a QueueScreen drawn: info (lobby.js screenInfo: who's on its pad), or what it shows in the Map Studio (its pad, empty) */
  drawQueue(scr, info) {
    if (!info) {
      const P = scr.qi ? this.qpads.find(p => p.link === scr.qi) : null, st = P && stationOf(P.mode);
      info = st ? { label: st.label, team: P.team, size: st.teams[P.team] || 1, n: 0, people: [], mine: -1, startT: 0, color: PAD_COLORS[P.team] || '#3d8bff' } : { none: true };
    }
    if (typeof Lobby === 'undefined') return;
    Lobby.paintScreen(scr.canvas.getContext('2d'), scr.canvas.width, scr.canvas.height, info, scr.look);
    scr.tex.needsUpdate = true;
  },
  /** is someone (their feet at pos) on QueuePad P: over its top (a little round it), not far above it */
  onQueuePad(P, pos) {
    const c = _iv.copy(P.c), q = _iq.copy(P.q);
    if (P.body) { c.applyQuaternion(P.body.grp.quaternion).add(P.body.grp.position); q.premultiply(P.body.grp.quaternion); }
    const l = _iw.copy(pos).sub(c).applyQuaternion(q.invert()), b = P.b;
    return Math.abs(l.x) <= b[3] / 2 + 0.25 && Math.abs(l.z) <= b[5] / 2 + 0.25 && l.y >= -b[4] / 2 - 0.3 && l.y <= b[4] / 2 + 1.2;
  },
  /** a Visible Attachment's ball (Roblox's: a small one where it is) */
  addAttBall(p, into) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#5fe08a', depthTest: false, transparent: true, opacity: 0.95 }));
    m.position.copy(p); m.renderOrder = 998;
    this.keep(m, into);
  },
  /** a GUI's size in its own pixels: a SurfaceGui's face (w x h units) at its PixelsPerStud, or its fixed CanvasSize; a
      BillboardGui's Size at 50 a stud */
  guiPx(gui, w, h) {
    if (gui.c === 'SurfaceGui') return gui.sm === 'fixed' ? [gui.cvs[0], gui.cvs[1]] : [w * INST_STUD * gui.pps, h * INST_STUD * gui.pps];
    return [w * INST_STUD * 50, h * INST_STUD * 50];
  },
  /** is this one worked (guis.js): it has something to press, scroll or type in, and the map's being played (or a script
      changes what's on it: live) */
  works(gui) { return !!gui.live || !(typeof Studio !== 'undefined' && Studio.on && !Studio.testing) && guiWorks(gui.k); },
  /** a canvas of one pixel, to lay a GUI out on without painting it; how many times one's been painted (rbx_game.js: sizes) */
  pen() { if (!this.penCv) { this.penCv = document.createElement('canvas'); this.penCv.width = this.penCv.height = 1; } return this.penCv; },
  drew: 0,
  /** a GUI's picture, w x h units: drawn, or the same one again: { tex, draw, ... }. own: one of its own, with where
      everything on it is (hits) and its size in its own pixels (gw, gh): a button pressed on one sign isn't on another */
  texFor(gui, w, h, own) {
    const kids = (gui.k || []).filter(x => x.on !== false);
    if (!kids.length || !(w > 0 && h > 0)) return null;
    const cap = gui.c === 'BillboardGui' ? 1024 : 2048;
    let ppu = Math.min(INST_PPU, cap / Math.max(w, h));
    if (w * h * ppu * ppu > 2.2e6) ppu = Math.sqrt(2.2e6 / (w * h));
    const W = Math.max(4, Math.round(w * ppu)), H = Math.max(4, Math.round(h * ppu)), [gw, gh] = this.guiPx(gui, w, h);
    const key = own ? 'own' + (this._own = (this._own || 0) + 1) : JSON.stringify([W, H, gw, gh, gui.k]);
    let e = this.tex.get(key);
    if (!e) {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const t = new THREE.CanvasTexture(cv);
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      e = { tex: t, canvas: cv, gw, gh, gui, hits: null, dirty: false };
      // (only: where everything is, nothing painted: a script asks for a size in the middle of changing them)
      e.draw = only => { const H2 = own ? [] : null; instDraw((only ? this.pen() : cv).getContext('2d'), W, H, gui, W / gw, H / gh, null, H2); e.hits = H2; if (!only) this.drew++; };
      e.draw();
      if (own) e.key = key;
      this.tex.set(key, e);
    }
    e.used = true;
    return e;
  },
  addSurface(b, k, pos, q, group) {
    // (on a part that isn't a box: on its own surface, as a Texture is (instFaceOf), a Wedge's slope as big as the slope)
    const fc = instFaceOf(b, k.face);
    if (fc === 'none') return;
    const F = INST_FACES[k.face] || INST_FACES.F, w = fc ? fc.s1 - fc.s0 : b[F.w], h = fc ? fc.t1 - fc.t0 : b[F.h], own = this.works(k), te = this.texFor(k, w, h, own), tx = te && te.tex;
    if (!tx) return;
    const li = k.li, br = Math.max(0, k.bri), off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, depthWrite: false, depthTest: !k.top };
    const mat = li > 0
      ? new THREE.MeshLambertMaterial(Object.assign({ map: tx, color: new THREE.Color(li, li, li), emissiveMap: tx, emissive: new THREE.Color(1 - li, 1 - li, 1 - li).multiplyScalar(br) }, off))
      : new THREE.MeshBasicMaterial(Object.assign({ map: tx, toneMapped: false, color: new THREE.Color(br, br, br) }, off));
    if (fc) {
      const m = new THREE.Mesh(instFaceGeo(fc, 0.012, (dl, dt) => [dl / w, 1 - dt / h]), mat);
      m.position.copy(pos); m.quaternion.copy(q);
      m.renderOrder = k.top ? 999 : 2;
      m.userData.inst = k.c;
      this.keep(m, group);
      if (own) this.guis.push({ of: this.of, gui: k, m, e: te, top: k.top });
      return;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const n = F.n, half = [b[3] / 2 + 0.012, b[4] / 2 + 0.012, b[5] / 2 + 0.012];
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...F.r), new THREE.Vector3(...F.u), new THREE.Vector3(...n))
      .setPosition(n[0] * half[0], n[1] * half[1], n[2] * half[2]);
    new THREE.Matrix4().compose(pos, q, _iOne).multiply(basis).decompose(m.position, m.quaternion, m.scale);
    m.renderOrder = k.top ? 999 : 2;
    m.userData.inst = k.c;
    this.keep(m, group);
    if (own) this.guis.push({ of: this.of, gui: k, m, e: te, top: k.top });
  },
  /** a Texture (repeated every StudsPerTile studs across its face, from its top left, as Roblox's) or a Decal (stretched
      over it) on one face of its part: lit as its part is, Color3 multiplying it */
  addDecal(b, k, pos, q, group) {
    if (k.tex === 'none' || k.tr >= 1) return;
    const fc = instFaceOf(b, k.face);
    if (fc === 'none') return;
    if (fc) { this.addDecalOn(b, fc, k, pos, q, group); return; }
    const F = INST_FACES[k.face] || INST_FACES.F, w = b[F.w], h = b[F.h], t = this.threeTex(k.tex);
    if (!t || !(w > 0 && h > 0)) return;
    if (k.c === 'Texture') {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const ru = w * INST_STUD / k.su, rv = h * INST_STUD / k.sv;
      t.repeat.set(ru, rv);
      t.offset.set(-k.ou / k.su, -rv + k.ov / k.sv);
    }
    const mat = new THREE.MeshLambertMaterial({ map: t, color: new THREE.Color(k.col), transparent: true, opacity: 1 - k.tr, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 - clamp(k.z, -50, 50) * 0.02 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const n = F.n, e = 0.006 + clamp(k.z, -50, 50) * 0.0002 + 0.003, half = [b[3] / 2 + e, b[4] / 2 + e, b[5] / 2 + e];
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...F.r), new THREE.Vector3(...F.u), new THREE.Vector3(...n))
      .setPosition(n[0] * half[0], n[1] * half[1], n[2] * half[2]);
    new THREE.Matrix4().compose(pos, q, _iOne).multiply(basis).decompose(m.position, m.quaternion, m.scale);
    m.renderOrder = 1; m.receiveShadow = instShaded(b);
    m.userData.inst = k.c; m.userData.ownTex = true; m.userData.k = k;
    this.keep(m, group);
  },
  /** a Decal's or a Texture's Color3 or Transparency changed, or a light's own numbers (a script's, maybe every frame): on what's
      there already. false: there's nothing yet, or no more (it's built again) */
  retint(k) {
    const m = this.objs.find(o => o.userData.k === k);
    if (!m || k.tr >= 1) return false;
    m.material.color.set(k.col); m.material.opacity = 1 - k.tr;
    return true;
  },
  relight(k) {
    const l = Lighting.lights.find(x => x.k === k);
    if (!l) return false;
    l.col.set(k.col); l.br = k.on === false ? 0 : k.br; l.rg = k.rg; l.an = k.an || 0;
    return !!k.sh === l.sh;
  },
  /** a Texture or a Decal on a face of a part that isn't a box (instFaceOf): on its own surface, a Texture from that face's
      top left every StudsPerTile studs (along a slope, as far as it goes), a Decal stretched over all of it */
  addDecalOn(b, fc, k, pos, q, group) {
    const t = this.threeTex(k.tex);
    if (!t) return;
    const W = fc.s1 - fc.s0, H = fc.t1 - fc.t0;
    let uv;
    if (k.c === 'Texture') { t.wrapS = t.wrapT = THREE.RepeatWrapping; uv = (dl, dt) => [(dl * INST_STUD - k.ou) / k.su, (k.ov - dt * INST_STUD) / k.sv]; }
    else uv = (dl, dt) => [dl / W, 1 - dt / H];
    const mat = new THREE.MeshLambertMaterial({ map: t, color: new THREE.Color(k.col), transparent: true, opacity: 1 - k.tr, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 - clamp(k.z, -50, 50) * 0.02 });
    const m = new THREE.Mesh(instFaceGeo(fc, 0.009 + clamp(k.z, -50, 50) * 0.0002, uv), mat);
    m.position.copy(pos); m.quaternion.copy(q);
    m.renderOrder = 1; m.receiveShadow = instShaded(b);
    m.userData.inst = k.c; m.userData.ownTex = true; m.userData.k = k;
    this.keep(m, group);
  },
  // ---------------------------------------------------------------- pictures (an Image: the game's own, or uploaded)
  imgs: new Map(),      // an uploaded one's id -> { im (an <img>), ok (loaded), users (the three.js textures drawing it) }
  /** an uploaded picture (server.js /tex/<id>): its <img> once it's loaded; null till then (asked for the first time: it's
      fetched, and everything using it drawn again when it comes) */
  image(id) {
    let e = this.imgs.get(id);
    if (!e) {
      const im = new Image();
      e = { im, ok: false, users: new Set() };
      this.imgs.set(id, e);
      im.onload = () => {
        e.ok = true;
        for (const t of e.users) t.needsUpdate = true;
        View3D.stale();
        for (const x of this.tex.values()) { x.draw(); x.tex.needsUpdate = true; }
        this.screenDirty = true;
        if (typeof StudioUI !== 'undefined' && StudioUI.onImage) StudioUI.onImage(id);
      };
      im.onerror = () => { e.bad = true; };
      if (location.protocol !== 'file:') im.src = '/tex/' + id;
    }
    return e.ok ? e.im : null;
  },
  /** a three.js texture of an Image, its own (its repeat, its offset): a built-in one drawn white on clear (Color3 tints it) */
  threeTex(id) {
    if (INST_IMAGES[id]) {
      const bt = this.builtTex || (this.builtTex = {});
      if (!bt[id]) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 256;
        const g = cv.getContext('2d');
        g.translate(16, 16); g.scale(224 / 24, 224 / 24); g.fillStyle = '#ffffff'; g.fill(new Path2D(INST_IMAGES[id]));
        bt[id] = cv;
      }
      const t = new THREE.CanvasTexture(bt[id]);
      t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
      return t;
    }
    if (!/^[a-f0-9]{16}$/.test(id)) return null;
    this.image(id);
    const e = this.imgs.get(id), t = new THREE.Texture(e.im);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (e.ok) t.needsUpdate = true;
    e.users.add(t);
    return t;
  },
  addBillboard(k, pos, group) {
    // (px: its Size's Offset, which only a script gives it: that many pixels on the screen however far off it is (frame), laid out as
    // the studs are, 100 pixels to a unit)
    const px = k.px || null, w = k.sz[0] + (px ? px[0] / 100 : 0), h = k.sz[1] + (px ? px[1] / 100 : 0), own = this.works(k), te = this.texFor(k, w, h, own), tx = te && te.tex;
    if (!tx) return;
    const br = Math.max(0, k.bri);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: !k.top, toneMapped: false, fog: false, color: new THREE.Color(br, br, br) }));
    s.scale.set(w, h, 1);
    s.position.set(pos.x + k.off[0], pos.y + k.off[1], pos.z + k.off[2]);
    if (k.top) s.renderOrder = 999;
    s.userData.inst = k.c;
    this.keep(s, group);
    if (k.far > 0 || px) this.bills.push({ of: this.of, o: s, far: k.far, sz: k.sz, px });
    if (own) this.guis.push({ of: this.of, gui: k, m: s, e: te, top: k.top });
  },
  /** every frame: a BillboardGui further off than its Max Distance isn't seen; the prompts sit on their parts (prompts.js); the GUIs worked
      (guis.js), those that changed drawn again; the ScreenGuis */
  frame(cam) {
    for (const e of this.bills) {
      e.o.visible = !(e.far > 0) || cam.position.distanceTo(e.o.getWorldPosition(_ip)) <= e.far;
      if (!e.px || !e.o.visible) continue;
      const deep = Math.max(0.05, e.o.getWorldPosition(_ip).sub(cam.position).dot(cam.getWorldDirection(_iv))), u = 2 * deep * Math.tan(cam.fov * Math.PI / 360) / (View.h / View.scale);
      e.o.scale.set(Math.max(1e-4, e.sz[0] + e.px[0] * u), Math.max(1e-4, e.sz[1] + e.px[1] * u), 1);
    }
    if (this.tickF !== G.frame && (this.ups.size || this.rel.length)) this.hideAll();          // (nobody's walking: a menu, watching a match)
    Prompts.frame(cam, G.dt || 0);
    Guis.frame(G.dt || 0);
    for (const g of this.guis) if (g.e.dirty) { g.e.dirty = false; g.e.draw(); g.e.tex.needsUpdate = true; }
    this.drawScreen();
  },

  // ---------------------------------------------------------------- ScreenGuis (the map's StarterGui: on the player's screen)
  /** the map's ScreenGuis (null: none): drawn over the 3D view, under the game's own HUD */
  setScreen(list, anew) {
    const l = Array.isArray(list) ? instCleanList(list, 'sgui') : [];
    const key = JSON.stringify(l);
    if (key === this.screenKey && !anew) return;          // (anew: as the map has them, whatever was scrolled or typed: a test begun, or over)
    Guis.reset();
    this.screenKey = key; this.screen = l; this.screenDirty = true;
  },
  /** the screen's as a map's scripts have them now (rbx_game.js: their own objects, changed as they go, not copies) */
  setLive(list) { this.screen = list; this.screenKey = null; this.screenDirty = true; },
  /** only: where everything is, nothing painted yet (as a sign's draw) */
  drawScreen(only) {
    let cv = this.screenCv;
    // (the Map Studio, editing: in the 3D view's room between its panels, as Roblox Studio lays them out, so none's behind a
    // panel; Test has them on the whole screen. View's Screen UI off: not drawn)
    const V = typeof Studio !== 'undefined' && Studio.on && !Studio.testing ? Studio.viewRect() : null, vk = V ? [V.x, V.y, V.w, V.h].join() : '';
    if (vk !== this.viewKey) { this.viewKey = vk; this.screenDirty = true; }
    // (a SurfaceGui or a BillboardGui in the StarterGui, as Roblox lets you: a script says what it's on, its Adornee. None, not drawn)
    const want = this.screen && this.screen.some(s => s.c === 'ScreenGui' && s.on && s.k && s.k.length) && G.state !== 'menu' && !(V && !SdObj.showUi);
    if (!want) { if (cv && !cv.hidden) { cv.hidden = true; } this.screens = []; return; }
    if (cv && cv.hidden) this.screenDirty = true;
    if (!cv) {
      cv = this.screenCv = document.createElement('canvas');
      cv.id = 'screengui';
      const at = document.getElementById('nametags');
      (at ? at.parentNode : document.body).insertBefore(cv, at ? at.nextSibling : null);
      this.screenDirty = true;
    }
    cv.hidden = false;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(View.w * dpr), H = Math.round(View.h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this.screenDirty = true; }
    if (!this.screenDirty) return;
    if (!only) { this.screenDirty = false; this.drew++; }
    // (laid out in the game's own layout pixels (1366 x 768, zoomed to the window: ui.js UI.scale), as its HUD is)
    const z = View.scale, k = z * dpr, g = (only ? this.pen() : cv).getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    const top = document.getElementById('topbar'), inset = top ? top.getBoundingClientRect().bottom / z : 0;
    this.screens = [];
    for (const s of this.screen.slice().sort((a, b) => a.dor - b.dor)) {
      if (!s.on || !s.k || s.c !== 'ScreenGui') continue;
      const R = V || { x: 0, y: s.igi ? 0 : inset, w: W / k, h: H / k - (s.igi ? 0 : inset) };
      g.setTransform(k, 0, 0, k, R.x * k, R.y * k);
      const us = instMod(s, 'UIScale'), hits = [];
      instKids(g, s, { x: 0, y: 0, w: R.w, h: R.h }, us ? us.s : 1, { kx: k, ky: k, probe: null, hits, m: INST_M0, clip: null, up: null }, 0);
      this.screens.push({ screen: true, gui: s, x0: R.x, y0: R.y, w: R.w, h: R.h, hits, works: hits.some(h => GUI_WORKS.includes(h.o.c)), modal: hits.some(h => h.o.mod && GUI_BTNS.includes(h.o.c)) });
    }
  },

  // ---------------------------------------------------------------- ProximityPrompts and RangeDoors
  /** where a prompt is now: its part's middle, its Attachment's point, its Model's middle (on one that falls: where it's got to) */
  centre(pr, out) {
    out.copy(pr.c);
    if (pr.body) out.applyQuaternion(pr.body.grp.quaternion).add(pr.body.grp.position);
    return out;
  },
  /** its part's middle (a prompt in an Attachment: not where it shows) */
  partCentre(pr, out) {
    out.copy(pr.pc || pr.c);
    if (pr.body) out.applyQuaternion(pr.body.grp.quaternion).add(pr.body.grp.position);
    return out;
  },
  /** its part's turn now */
  quatOf(pr, out) { out.copy(pr.q); if (pr.body) out.premultiply(pr.body.grp.quaternion); return out; },
  /** is a body's middle (pos: its feet) inside a prompt's (a door's) part (a little round it)? */
  inside(pr, pos) {
    const b = pr.b, c = this.partCentre(pr, _ip);
    _iv.set(pos.x - c.x, pos.y + 0.6 - c.y, pos.z - c.z).applyQuaternion(this.quatOf(pr, _iq).invert());
    return Math.abs(_iv.x) <= b[3] / 2 + 0.3 && Math.abs(_iv.y) <= b[4] / 2 + 0.6 && Math.abs(_iv.z) <= b[5] / 2 + 0.3;
  },
  /** each frame you can walk (the lobby, the range, a match, a test in the Map Studio): the prompts in your reach shown
      (prompts.js), their keys, taps and holds; a touch one or a RangeDoor that's walked into, done. p null: none for anybody */
  tick(dt, p) {
    this.tickF = G.frame;
    if (!p || !p.alive || G.uiOpen || Chat.isTyping()) { this.hideAll(); return; }
    for (const d of this.doors) {
      const on = this.inside(d, p.pos);
      if (on && d.armed) { d.armed = false; this.door(); return; }
      if (!on) d.armed = true;
    }
    for (const pr of this.prompts) {
      if (pr.k.trig !== 'touch' || this.away(pr)) continue;
      // (walked into: done once, then not again until you've come out of it)
      const on = this.inside(pr, p.pos);
      if (on && pr.k.armed !== false) { pr.k.armed = false; this.rel.push({ k: pr.k, pr }); this.fire(pr); return; }
      if (!on) pr.k.armed = true;
    }
    const now = this.reach(p);
    for (const st of [...this.ups.values()]) if (!now.some(pr => pr.k === st.k)) this.unshow(st);
    for (const pr of now) {
      const st = this.ups.get(pr.k);
      if (st) { st.pr = pr; continue; }          // (the same one built again, a script having changed something of its part's: still that one)
      const n = { k: pr.k, pr, hold: 0, holding: false, needUp: this.keyOf(pr.k).down, fired: false, tap: false, ask: false };
      this.ups.set(pr.k, n);
      Prompts.show(n);
      this.said('Shown', pr);
    }
    for (const st of [...this.ups.values()]) {
      const k = st.k, key = this.keyOf(k), held = key.down || st.tap || st.ask;
      if (!held) { st.needUp = false; if (st.fired) { st.fired = false; this.said('Ended', st.pr); } }
      if (k.hold > 0) {
        if (held && !st.needUp) {
          if (!st.holding) { st.holding = true; st.hold = 0; this.said('HoldBegan', st.pr); }
          st.hold += dt;
          if (st.hold >= k.hold) { st.holding = false; this.said('HoldEnded', st.pr); this.use(st); }
        } else if (st.holding) { st.holding = false; this.said('HoldEnded', st.pr); }
      } else if ((key.hit || st.ask) && !st.needUp) this.use(st);
      if (this.tickF !== G.frame || G.uiOpen) break;          // (it took you somewhere)
    }
    this.letUp();
  },
  /** the prompts in p's reach now, as Roblox picks them (its docs, and the tests that come with its own prompt: their ask,
      2026-12-23, "you should check how it works"): on your screen; its MaxActivationDistance from your HumanoidRootPart; with
      RequiresLineOfSight, nothing between the camera and it (its own part, or Model, doesn't count). Of those with one key
      (Exclusivity OnePerButton), and of all the OneGlobally ones, the one nearest to where you look; AlwaysShow: every one */
  reach(p) {
    if (!this.prompts.length) return [];
    const cam = World.camera, root = _iw.set(p.pos.x, p.pos.y + 1.5, p.pos.z), look = cam.getWorldDirection(this._pd || (this._pd = new THREE.Vector3())), l = [];
    for (const pr of this.prompts) {
      const k = pr.k;
      if (k.trig === 'touch' || this.away(pr)) continue;
      const c = this.centre(pr, this._pc || (this._pc = new THREE.Vector3()));
      if (root.distanceTo(c) > k.dist) continue;
      const n = _iv.copy(c).project(cam);
      if (n.z >= 1 || Math.abs(n.x) > 1 || Math.abs(n.y) > 1) continue;
      if (k.rlos && !this.sees(pr, c, cam.position)) continue;
      // (how far off where you look; the one that's up keeps it till another's a little nearer, so two don't flicker)
      l.push({ pr, a: _iv.copy(c).sub(cam.position).normalize().dot(look) + (this.ups.has(k) ? 0.002 : 0) });
    }
    l.sort((a, b) => b.a - a.a);
    const out = [], keys = new Set();
    let glob = false;
    for (const { pr } of l) {
      const x = pr.k.exc;
      if (x === 'glob') { if (glob) continue; glob = true; }
      else if (x !== 'always') { const id = Input.scheme === 'touch' ? pr.k.kc : this.keyName(pr.k); if (keys.has(id)) continue; keys.add(id); }
      out.push(pr);
      if (out.length >= 16) break;          // (ProximityPromptService.MaxPromptsVisible)
    }
    return out;
  },
  /** what it's on isn't there now: a Rig that's down */
  away(pr) { return !!(pr.body && pr.body.grp && !pr.body.grp.visible); },
  /** nothing between a prompt (at c) and there but what it's on: its part, or any part of its Model (own) */
  sees(pr, c, from) {
    const d = this._ps || (this._ps = new THREE.Vector3()), L = d.copy(c).sub(from).length();
    if (L < 0.05) return true;
    d.multiplyScalar(1 / L);
    let into = L;
    if (typeof pr.own === 'function') { for (const b of pr.own()) into = Math.min(into, this.enterAt(b, _ip.set(b[0], b[1], b[2]), instQuat(b[11], _iq), from, d)); }
    else if (pr.own) {
      // (they fall: from where they were made)
      const g = pr.body && pr.body.grp, qi = g && g.quaternion.clone().invert(), o = g ? from.clone().sub(g.position).applyQuaternion(qi) : from, w = g ? d.clone().applyQuaternion(qi) : d;
      for (const b of pr.own) into = Math.min(into, this.enterAt(b, _ip.set(b[0], b[1], b[2]), instQuat(b[11], _iq), o, w));
    }
    else if (pr.b && pr.b[3] > 0) into = Math.min(into, this.enterAt(pr.b, this.partCentre(pr, _ip), this.quatOf(pr, _iq), from, d));
    return into <= 0.05 || World.raycast(from, d, into) >= into - 0.05;
  },
  /** a prompt's key now: that key itself, whatever it's bound to here (E and B are, to things of the game's: they never came).
      'use' (one kept from before 2026-12-23, and a controller with no GamepadKeyCode of its own): the Interact hotkey. code: a
      key that's no letter, which a script may give it */
  keyOf(k) {
    const own = Input.scheme === 'pad' ? k.pad || '' : k.code || (k.kc && k.kc !== 'use' ? 'Key' + k.kc : '');
    return own ? { down: Input.codes.has(own), hit: Input.codesHit.has(own) } : { down: Input.down('Act:use'), hit: Input.pressed('Act:use') };
  },
  /** and what's on it */
  keyName(k) { return Input.scheme === 'pad' ? (k.pad ? Binds.name(k.pad) : Binds.label('use')) : k.kc && k.kc !== 'use' ? k.kc : Binds.label('use'); },
  /** a prompt used: not again till its key's been let go of */
  use(st) { st.needUp = true; st.fired = true; this.fire(st.pr); },
  /** a finger (or the mouse, ClickablePrompt) down on a prompt: its key's. true: it's taken it. (Used there and then where it has
      no HoldDuration: a browser only opens a page from the press itself) */
  press(st) {
    if (G.uiOpen || this.ups.get(st.k) !== st || (Input.scheme !== 'touch' && !st.k.cp)) return false;
    st.tap = true;
    if (!(st.k.hold > 0) && !st.needUp) this.use(st);
    return true;
  },
  /** a script's InputHoldBegin (on) and InputHoldEnd, on the prompt that's k */
  ask(k, on) { const st = this.ups.get(k); if (st) st.ask = on; },
  /** a prompt goes: out of reach, or off */
  unshow(st) {
    if (st.holding) { st.holding = false; this.said('HoldEnded', st.pr); }
    if (st.fired) this.rel.push(st);
    this.ups.delete(st.k);
    Prompts.hide(st);
    this.said('Hidden', st.pr);
  },
  hideAll() { for (const st of [...this.ups.values()]) this.unshow(st); this.letUp(); },
  /** those that went while their key was still down (TriggerEnded: once it's let go of) */
  letUp() {
    if (this.rel.length) this.rel = this.rel.filter(st => { if (st.pr.k.trig !== 'touch' && (this.keyOf(st.k).down || st.tap)) return true; this.said('Ended', st.pr); return false; });
  },
  /** how far along a ray (from o, the way d) it gets into a part (b, its middle at c, turned q: its own turned box): 0 from inside it */
  enterAt(b, c, q, o, d) {
    const T = this._ea || (this._ea = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()]), qi = T[2].copy(q).invert();
    const lo = T[0].copy(o).sub(c).applyQuaternion(qi), ld = T[1].copy(d).applyQuaternion(qi);
    let t0 = 0, t1 = Infinity;
    for (const [p, v, h] of [[lo.x, ld.x, b[3] / 2], [lo.y, ld.y, b[4] / 2], [lo.z, ld.z, b[5] / 2]]) {
      if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) return Infinity; continue; }
      let a = (-h - p) / v, z = (h - p) / v;
      if (a > z) { const t = a; a = z; z = t; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, z);
    }
    return t0 <= t1 ? t0 : Infinity;
  },
  /** out of a place that ticked (a test stopped): no prompt left up */
  stop() { this.ups.clear(); this.rel = []; Prompts.clear(); },
  /** a RangeDoor walked into: the Shooting Range (from the lobby) */
  door() {
    const testing = typeof Studio !== 'undefined' && Studio.on && Studio.testing;
    if (testing) { UI.toast('A RangeDoor: in the game, walking into it goes to the Shooting Range.'); return; }
    if (G.state === 'lobby') { Sfx.play('click', 0.6); Range.enter(); }
  },
  /** what happens to a prompt, told to the map's scripts (hear: rbx_game.js): 'Shown', 'Hidden', 'HoldBegan', 'HoldEnded', 'Triggered', 'Ended' */
  hear: null,
  said(what, pr) { if (this.hear) this.hear(what, pr); },
  /** a prompt used: its Action */
  fire(pr) {
    const k = pr.k, arg = (k.arg || '').trim();
    this.said('Triggered', pr);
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
  /** a new one of class c, its properties at their defaults (v: the part it goes in; screen: it goes in a ScreenGui, where
      new ones are as Roblox Studio's: black text on white, 14 pixels, their own size in pixels). A new SurfaceGui or
      BillboardGui has a TextLabel in it (an empty one shows nothing) */
  make(c, v, screen) {
    const S = INST_SCHEMA[c];
    if (!S) return null;
    const o = { i: instId(), c };
    for (const [k, , , d] of S.p) o[k] = Array.isArray(d) ? d.slice() : d && typeof d === 'object' ? {} : d;
    if (c === 'BillboardGui' && v) o.off = [0, Math.round((v[4] / 2 + o.sz[1] / 2 + 0.3) * 1000) / 1000, 0];
    if (c === 'ProximityPrompt' && v && v[10]) o.ot = String(v[10]).slice(0, 40);
    if (c === 'SurfaceGui' || c === 'BillboardGui') o.k = [this.make('TextLabel')];
    if (screen && S.t === 'obj') {
      Object.assign(o, { bg: '#ffffff', tc: '#000000', ts: false, tw: false, f: 'inter', b: false });
      o.size = INST_TEXTS.includes(c) ? [0, 200, 0, 50] : [0, 100, 0, 100];
      if (c === 'ScrollingFrame') o.size = [0, 200, 0, 200];
    }
    if (c === 'ImageLabel' || c === 'ImageButton') o.img = 'star';
    if (c === 'TextBox' && !screen) o.ph = 'Type here';
    return o;
  },
  /** what's in it: a part's objects (its properties' k), a service's (the StarterGui's ScreenGuis, Lighting's Sky...), a Rig's: its body, and what's been
      put in it (rigList: their ask, 2026-12-23) */
  kids(v) {
    if (Array.isArray(v)) { const p = v[12]; return p && Array.isArray(p.k) ? p.k : []; }
    if (v && v.rg) { let l = this.bodies.get(v); if (!l) this.bodies.set(v, l = rigList(v)); return l; }          // (a map's values are replaced, never changed)
    return v && Array.isArray(v.k) ? v.k : [];
  },
  bodies: new WeakMap(),
  /** which of a body's own things (RIG_BODY's: its Head, the Neck in that) is at path in v, a Rig: null, none of them */
  std(v, path) {
    if (!v || !v.rg || !path || !path.length) return null;
    let l = RIG_BODY, s = null;
    for (const i of path) { s = (l || []).find(x => x.i === i); if (!s) return null; l = s.k; }
    return s;
  },
  /** ... and the part of the body that is, or is in: its name; '': none */
  limb(v, path) { return v && v.rg && path && RIG_ROLE[path[0]] !== undefined ? path[0] : ''; },
  /** what the top of what's in v goes in: 'part', a service's key ('sgui', 'light'), 'rig', 'grp' (a Model, a Folder) */
  rootOf(v) { return Array.isArray(v) || !v ? 'part' : v.u || (v.rg ? 'rig' : 'grp'); },
  /** one in v by its path (its id and those it's in, outermost first): { kid, gui (what it's in, or null), chain (all of
      them, outermost first) } */
  find(v, path) {
    if (!path || !path.length) return null;
    let list = this.kids(v), kid = null;
    const chain = [];
    for (const id of path) {
      kid = list.find(x => x.i === id);
      if (!kid) return null;
      chain.push(kid);
      list = kid.k || [];
    }
    return { kid, gui: chain.length > 1 ? chain[chain.length - 2] : null, chain };
  },
  /** v (a copy) with what's in it as list (packed, as the server keeps it) */
  withList(v, list) {
    if (v && v.rg) return INST_K.rig(v, list);
    const l = instPackList(list, this.rootOf(v));
    if (Array.isArray(v)) return sdWithProps(v, { k: l.length ? l : null });
    const n = Object.assign({}, v);
    if (l.length) n.k = l; else delete n.k;
    return n;
  },
  /** v (a copy) with the one at path changed by fn (its copy in, the new one out; null: taken out) */
  withKid(v, path, fn) {
    const list = JSON.parse(JSON.stringify(this.kids(v)));
    let arr = list;
    for (let d = 0; d < path.length; d++) {
      const at = arr.findIndex(x => x.i === path[d]);
      if (at < 0) return v;
      if (d === path.length - 1) { const n = fn(arr[at]); if (n) arr[at] = n; else arr.splice(at, 1); break; }
      arr = arr[at].k = arr[at].k || [];
    }
    return this.withList(v, list);
  },
  /** v (a copy) with o put in what's at path (none: v itself); null if it's full */
  withAdded(v, path, o) {
    const list = JSON.parse(JSON.stringify(this.kids(v)));
    let arr = list;
    for (const id of path || []) {
      const x = arr.find(y => y.i === id);
      if (!x) return null;
      arr = x.k = x.k || [];
    }
    if (arr.length >= INST_MAX || this.count(list) + this.count([o]) > INST_ALL + (v && v.rg ? this.count(RIG_BODY) : 0)) return null;
    arr.push(o);
    return this.withList(v, list);
  },
  /** how many objects, however deep */
  count(list) { let n = 0; for (const o of list || []) n += 1 + this.count(o.k); return n; },
  /** what can go in a part ('part'), a service (its key: 'sgui', 'light') or one of these classes; list: what's in it already (a body has one Humanoid, one Animator) */
  canHold(inside, list) { return Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].in.includes(inside) && !(INST_SCHEMA[c].t === 'rig' && (list || []).some(k => k.c === c))); },
  /** what the Properties panel shows of an object that isn't kept (Roblox's read-only ones): its AbsolutePosition,
      AbsoluteSize, AbsoluteRotation; a text's ContentText, TextBounds, TextFits. v: its part (or the StarterGui), path */
  info(v, path) {
    const f = this.find(v, path);
    if (!f) return null;
    // (the GUI it's in: straight in a part, or in an Attachment, a Folder or one of a Rig's parts that's in one)
    const at = f.chain.findIndex(k => INST_GUIS.includes(k.c)), top = f.chain[at];
    if (!top || f.kid === top) return null;
    // (the GUI, every property, drawn on a canvas of its own size in pixels, to see where it all goes)
    const gui = instCleanList([top], top.c === 'ScreenGui' ? 'sgui' : 'part')[0], p = Array.isArray(v) ? v : at === 1 ? Studio.limbOf(v, path[0]) : null;
    if (!gui) return null;
    let gw, gh;
    if (top.c === 'ScreenGui') { const V = Studio.viewRect(); gw = V.w; gh = V.h; }
    else if (top.c === 'SurfaceGui' && p) { const F = INST_FACES[gui.face] || INST_FACES.F, fc = instFaceOf(p, gui.face), on = fc && fc !== 'none'; [gw, gh] = this.guiPx(gui, on ? fc.s1 - fc.s0 : p[F.w], on ? fc.t1 - fc.t0 : p[F.h]); }
    else [gw, gh] = this.guiPx(gui, gui.sz ? gui.sz[0] : 1, gui.sz ? gui.sz[1] : 1);
    const cv = this._icv || (this._icv = document.createElement('canvas'));
    cv.width = Math.max(1, Math.min(2048, Math.round(gw))); cv.height = Math.max(1, Math.min(2048, Math.round(gh)));
    const probe = { i: f.kid.i };
    instDraw(cv.getContext('2d'), cv.width, cv.height, gui, cv.width / gw, cv.height / gh, probe);
    return probe;
  }
};
