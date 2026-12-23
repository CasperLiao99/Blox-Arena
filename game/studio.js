/* =====================================================================
   studio.js — the Map Studio (their ask, 2026-12-16: "edit or make the map
   and the texture of the map like in Roblox Studio for me or admin, and
   show like teamwork in Roblox Studio when someone joins to make edits").
   The Owner and admins build arenas inside the game, online, together:
   Roblox Studio's way of working (its Home tab's tools and keys, Explorer,
   Properties, Team Create) in our look (studioui.js draws the panels).

   A map here is parts (maps.js's boxes: [x, y, z, sizeX, sizeY, sizeZ,
   colour, material, collides, ramp, name, orientation]) and starts ({ sp:
   a blue | b red | c green | f FFA, x, y, z, yaw }), each under an id. A
   part's orientation is Roblox's Orientation: [x, y, z] in degrees, at any
   angle (their answer, 2026-12-17: "any angle"; world.js collides with it),
   left out while it's 0, 0, 0; its name is '' when it has an orientation
   and no name. The server keeps the draft (server.js, Map Studio) and puts
   everyone's changes in, in the order they come, sending each to all who
   have the map open, its maker too: what you see is the server's map with
   your own changes that haven't come back yet laid on top again (view =
   doc + pend), so two people moving the same part end up seeing the same.
   It also keeps the map's history: who made it, who changed it and how
   much, who published it (their ask, 2026-12-17: studioui.js shows it).

   Camera (as Studio's): hold the right button and move the mouse to look,
   W A S D to fly, Q / E down and up, Shift slower, the wheel in and out,
   F to look at what's selected. Click a part to select it (Shift or Ctrl:
   add or take off), drag on nothing for a box around several. Tools
   (Ctrl+1..4 or 1..4): Select, Move (six arrows), Scale (a handle on each
   face, on the part's own faces when it's turned) and Rotate (a ring per
   axis, turning by the Turn snap's steps: 15 degrees, as Roblox Studio's,
   or freely with it off). Ctrl+L: the handles along the world's axes or
   the part's own (Local), as Roblox Studio's. Ctrl+Z / Ctrl+Y undo and
   redo your own changes, Ctrl+C / V / D copy, paste and duplicate, Delete
   takes them out, Ctrl+R turns them round a quarter, Ctrl+T tips them
   over. Test walks the map as a player; Publish puts it in the game
   (mapstore.js), for the modes the admins pick for it.

   On a touch screen (their answer, 2026-12-17: the Map Studio on phones
   too): one finger taps to select (Multi on: adds, as Shift), drags a
   handle, or turns the camera on nothing (Box on: draws a box to select
   with); two fingers pinch to fly in and out and slide to move the camera;
   the left thumb's corner (the game's joystick's, mobile.js) flies as
   W A S D; the touch pad's buttons do the keys (studioui.js).
   ===================================================================== */
'use strict';

/** the materials, as the picker lists them: [kind (World), name] (every one there is: matlib.js) */
const SD_MATS = MAT_LIST.map(m => [m.k, m.n]);
const SD_SWATCH = ['#ffffff', '#eef0f3', '#c4cad2', '#7b8592', '#2f3540', '#111418', '#ff5a52', '#c0563f', '#e8481a', '#f2b134', '#ffd24a', '#fff4c2',
  '#41d67a', '#3f9b4b', '#4a9a6a', '#3d8bff', '#3f7fc0', '#22d3ee', '#bfe3ff', '#c084fc', '#fb7185', '#7a5230', '#d9a23a', '#e3ddd2'];
/* Studs (their ask, 2026-12-21: "use studs instead of meters"): the Studio shows and takes every length in studs, as
   Roblox Studio does; the maps keep the game's units (core.js: 1 stud = 0.5 units), so nothing already built changes */
const SD_STUD = 2;                // studs a unit
const sdStud = u => Math.round(u * SD_STUD * 1000) / 1000;
/** the Move step's ▼ list, in studs (Roblox Studio's own is 1 stud) */
const SD_VIEW_TOP = 106, SD_VIEW_FOOT = 22;          // the ribbon's foot and the status line's height (index.html: .sdk): viewRect
const SD_SNAPS = [0, 0.2, 0.5, 1, 2, 4, 8];
/** the Rotate tool's steps, in degrees (0: any angle); Roblox Studio's own is 15 */
const SD_TURNS = [0, 1, 5, 15, 30, 45, 90];
/** the Snap to Grid boxes (studioui.js): any step can be typed, from min to max, dp places kept; list: the ▼'s (0: Off).
    on: the step in use (0: off), v: the one in the box, kept while it's off. Both kept in the game's units (radians' degrees
    for Rotate); k: what one of them is in the box's unit (Move: studs) */
const SD_SNAPBOX = {
  turn: { n: 'Rotate', unit: '°', min: 0.1, max: 180, dp: 2, k: 1, list: SD_TURNS, on: 'turnSnap', v: 'turnV' },
  snap: { n: 'Move', unit: ' studs', min: 0.01, max: 128, dp: 3, k: SD_STUD, list: SD_SNAPS, on: 'snap', v: 'snapV' }
};
const SD_NEW_SIZE = 90;           // a new map's first floor (its walls round it: parts like any other)
const SD_EDGE_H = 120;           // a built-in map's old edge as walls you can't see: how tall (it had none: nothing went over it)
const SD_SIDES = { a: { n: 'Blue start', c: '#3d8bff' }, b: { n: 'Red start', c: '#ff5a52' }, c: { n: 'Green start', c: '#41d67a' }, d: { n: 'Yellow start', c: '#f2c230' }, f: { n: 'FFA spot', c: '#c084fc' } };
/** Insert's parts: their size, colour, material, whether they collide, ramp; p: their other properties (sdWithProps).
    The shapes first, as Roblox Studio's Part menu (their ask, 2026-12-17), each as big as Roblox's new one (a Block 4 x 1 x
    2 studs, grey Plastic: 1 unit is 2 studs); then the game's own ready-made ones */
const SD_INSERT = {
  block: { n: 'Block', g: 'Parts', ic: 'part', v: [2, 0.5, 1, '#a3a2a5', 'stud', true, 0] },
  ball: { n: 'Sphere', g: 'Parts', ic: 'ball', v: [1, 1, 1, '#a3a2a5', 'stud', true, 0], p: { s: 'ball' } },
  cyl: { n: 'Cylinder', g: 'Parts', ic: 'cyl', v: [1, 1, 1, '#a3a2a5', 'stud', true, 0], p: { s: 'cyl' } },
  wedge: { n: 'Wedge', g: 'Parts', ic: 'ramp', v: [2, 0.5, 1, '#a3a2a5', 'stud', true, '+z'] },
  cw: { n: 'Corner Wedge', g: 'Parts', ic: 'cw', v: [1, 1, 1, '#a3a2a5', 'stud', true, 0], p: { s: 'cw' } },
  wall: { n: 'Wall', g: 'Ready-made', ic: 'part', v: [8, 3.2, 0.8, '#eef0f3', 'tile', true, 0] },
  floor: { n: 'Floor', g: 'Ready-made', ic: 'part', v: [8, 0.2, 8, '#c4cad2', 'tile', true, 0] },
  ramp: { n: 'Ramp', g: 'Ready-made', ic: 'ramp', v: [4, 2, 6, '#d5dae1', 'tile', true, '+z'] },
  light: { n: 'Light strip', g: 'Ready-made', ic: 'part', v: [4, 0.12, 0.4, '#fff4c2', 'neon', false, 0] },
  glass: { n: 'Window', g: 'Ready-made', ic: 'part', v: [4, 3, 0.2, '#bfe3ff', 'glass', true, 0], p: { t: 0.6 } },
  invis: { n: 'Invisible Wall', g: 'Ready-made', ic: 'part', v: [8, 12, 1, '#ffffff', 'smooth', true, 0], p: { t: 1 } },
  // (parts with objects in them, ready to go (k: its objects). The lobby's range entrance (their ask, 2026-12-21: "add
  // lobby's shooting range entrance as a part like default part"): the whole of it as a Model (many: its parts, maps.js
  // rangeEntrance), or just its door, an invisible part that's walked into for the Shooting Range)
  rentr: { n: 'Range Entrance', g: 'Ready-made', ic: 'model', many: () => rangeEntrance(0, 0) },
  // (a RangeDoor (their ask, 2026-12-21: "Range Door shouldnt be activate by the proximityprompt it should be a new type of
  // part like ClassName == RangeDoor"): a part whose ClassName is RangeDoor, walked into for the Shooting Range: instances.js)
  rdoor: { n: 'Range Door', g: 'Ready-made', ic: 'door', v: [4.2, 3, 5.2, '#47c6ff', 'smooth', false, 0], p: { t: 1, cs: 0, cn: 'RangeDoor' } },
  sign: { n: 'Sign', g: 'Ready-made', ic: 'sgui', v: [3, 1, 0.1, '#151a24', 'smooth', false, 0],
    k: () => [Object.assign(Inst.make('SurfaceGui'), { k: [Object.assign(Inst.make('TextLabel'), { t: 'SIGN', bt: 1, st: 0.4 })] })] },
  btext: { n: 'Floating Text', g: 'Ready-made', ic: 'bgui', v: [0.5, 0.5, 0.5, '#ffffff', 'smooth', false, 0], p: { t: 1, cs: 0 },
    k: v => [Object.assign(Inst.make('BillboardGui', v), { sz: [4, 1.2], k: [Object.assign(Inst.make('TextLabel'), { t: 'Text', bt: 1, st: 0 })] })] },
  lamp: { n: 'Lamp', g: 'Ready-made', ic: 'bulb', v: [0.6, 0.6, 0.6, '#fff4c2', 'neon', false, 0], p: { s: 'ball' },
    k: () => [Inst.make('PointLight')] },
  // (a QueuePad, a QueueScreen (their ask, 2026-12-21: "make the QueuePad as a new Class (which looks like a default part and
  // customizable) also the queue screen (which also can be customizable)"): a QueuePad as Roblox's new Block, made bigger to
  // stand on; its GameMode, its Team and its Screen in Properties. A QueueScreen a thin panel, its picture on its Front)
  qpad: { n: 'QueuePad', g: 'Lobby', ic: 'qpad', v: [2, 0.5, 2, '#a3a2a5', 'stud', true, 0], p: { cn: 'QueuePad', qm: '1v1', qt: 0 } },
  qscreen: { n: 'QueueScreen', g: 'Lobby', ic: 'qscreen', v: [2.2, 2.2, 0.06, '#0c1526', 'smooth', true, 0], p: { cn: 'QueueScreen', qf: 'F', cs: 0 } },
  // (Roblox's ThumbnailCamera (their ask, 2026-12-21: "or add new thumbnail camera class for creator to use"): where the
  // map's picture is taken from (Create's card, the vote's), looking along its Front. Put where the camera is now, facing
  // the way it does; never drawn in the game, nothing collides with it)
  // (a Camera (their ask, 2026-12-22: "add new instance "Camera" class which can work with ViewportFrame or Thumbnail camera
  // like roblox studio"): one named ThumbnailCamera is that, as Roblox's; any can be a ViewportFrame's CurrentCamera: view3d.js)
  cam: { n: 'Camera', g: 'Map', ic: 'cam', v: V3_CAM, p: { cn: 'Camera', cs: 0 } },
  tcam: { n: 'ThumbnailCamera', g: 'Map', ic: 'tcam', v: V3_CAM, p: { cn: 'Camera', cs: 0 } }
};
/** the ClassNames a part can have (sdWithProps keeps no other): a Part (none), a RangeDoor, a QueuePad, a QueueScreen; and
    each one's own properties (qm GameMode, qt Team, qs its QueueScreen's ScreenId; qi a screen's ScreenId, qf its Face,
    qb its Background, qc its Text, qa its Accent ('' the pad's team's), qg 0: no grid) */
const SD_CLASSES = { RangeDoor: [], QueuePad: ['qm', 'qt', 'qs'], QueueScreen: ['qi', 'qf', 'qb', 'qc', 'qa', 'qg'], Camera: ['fov'] };
const SD_CLASS_KEYS = ['qm', 'qt', 'qs', 'qi', 'qf', 'qb', 'qc', 'qa', 'qg', 'fov'];
/** a part's shape as the Studio names it: block, ball, cyl, wedge (a ramp) or cw */
const sdShape = v => (sdIsPart(v) ? (v[12] && v[12].s) || (v[9] ? 'wedge' : 'block') : null);
/** a Ball's three sizes are one, a Cylinder's two across it are (as Roblox's): n's sizes after its axis i (0-2) changed */
function sdShapeSize(n, i) {
  const s = sdShape(n);
  if (s === 'ball') n[3] = n[4] = n[5] = n[3 + i];
  else if (s === 'cyl' && i > 0) n[4] = n[5] = n[3 + i];
  return n;
}
/** a part's sides as planes in its own frame ([nx, ny, nz, d]: inside is n.p <= d), for one that's not a box, a ball or a
    cylinder: a Wedge (rising toward v[9]) or a Corner Wedge (world.js solidOf's) */
function sdPlanes(v) {
  const hx = v[3] / 2, hy = v[4] / 2, hz = v[5] / 2;
  if (sdShape(v) === 'cw') {
    const L1 = Math.hypot(hx, hy), L2 = Math.hypot(hz, hy);
    return [[0, -1, 0, hy], [1, 0, 0, hx], [0, 0, -1, hz], [-hy / L1, hx / L1, 0, 0], [0, hz / L2, hy / L2, 0]];
  }
  const r = v[9], zr = r[1] === 'z', sg = r[0] === '-' ? -1 : 1, hl = zr ? hz : hx, L = Math.hypot(hl, hy);
  const P = [[0, -1, 0, hy]];
  if (zr) P.push([0, 0, sg, hz], [1, 0, 0, hx], [-1, 0, 0, hx], [0, hl / L, -sg * hy / L, 0]);
  else P.push([sg, 0, 0, hx], [0, 0, 1, hz], [0, 0, -1, hz], [-sg * hy / L, hl / L, 0, 0]);
  return P;
}
/** a ray in a part's own frame (from o along d) against its shape: the distance in, or -1 if it misses (inside: 0) */
function sdHitLocal(v, o, d) {
  const sh = sdShape(v), hx = v[3] / 2, hy = v[4] / 2, hz = v[5] / 2;
  if (sh === 'ball') {
    const R = Math.min(hx, hy, hz), b = o.dot(d), c = o.lengthSq() - R * R, q = b * b - c;
    if (q < 0) return -1;
    const t0 = -b - Math.sqrt(q), t1 = -b + Math.sqrt(q);
    return t1 < 0 ? -1 : Math.max(0, t0);
  }
  if (sh === 'cyl') {
    // (along its own x: between its two ends, inside its round side)
    const R = Math.min(hy, hz);
    let a0 = -Infinity, a1 = Infinity;
    if (Math.abs(d.x) < 1e-12) { if (Math.abs(o.x) > hx) return -1; }
    else { const ta = (-hx - o.x) / d.x, tb = (hx - o.x) / d.x; a0 = Math.min(ta, tb); a1 = Math.max(ta, tb); }
    const A = d.y * d.y + d.z * d.z, B = o.y * d.y + o.z * d.z, C = o.y * o.y + o.z * o.z - R * R;
    if (A < 1e-12) { if (C > 0) return -1; }
    else { const q = B * B - A * C; if (q < 0) return -1; const r = Math.sqrt(q); a0 = Math.max(a0, (-B - r) / A); a1 = Math.min(a1, (-B + r) / A); }
    return a0 > a1 || a1 < 0 ? -1 : Math.max(0, a0);
  }
  const P = sh === 'block' ? [[1, 0, 0, hx], [-1, 0, 0, hx], [0, 1, 0, hy], [0, -1, 0, hy], [0, 0, 1, hz], [0, 0, -1, hz]] : sdPlanes(v);
  let a0 = -Infinity, a1 = Infinity;
  for (const [nx, ny, nz, dd] of P) {
    const dn = nx * d.x + ny * d.y + nz * d.z, dist = dd - (nx * o.x + ny * o.y + nz * o.z);
    if (Math.abs(dn) < 1e-12) { if (dist < 0) return -1; continue; }
    const t = dist / dn;
    if (dn < 0) a0 = Math.max(a0, t); else a1 = Math.min(a1, t);
    if (a0 > a1) return -1;
  }
  return a1 < 0 ? -1 : Math.max(0, a0);
}
const SD_AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const SD_AXC = ['#ff4d5e', '#46d36a', '#3d8bff'];
/** a corner's sides (x, y, z: -1 or 1), in the order the selection box's edges join them */
const SD_CORNERS = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]];
const sdIsPart = v => Array.isArray(v);
/* Models and Folders (their ask, 2026-12-21: "add folder model", Roblox Studio's): { g: 'm' a Model | 'f' a Folder, n: its
   Name, p?: what it's in }. A part says what it's in with its properties' p, a start with its own p (none: the Workspace).
   A Model moves, scales (evenly, as Roblox's) and turns as one, and a click on any of its parts in the 3D view selects it
   (Alt: just the part); a Folder only keeps things together. Neither reaches the game (Publish leaves them out) unless the map has
   scripts, which go by them (instances.js instTree). k: the objects straight in it, a Script's first */
const sdIsGroup = v => !!v && !Array.isArray(v) && (v.g === 'm' || v.g === 'f');
const sdIsStart = v => !!v && !Array.isArray(v) && typeof v.sp === 'string';
/* Rigs (their ask, 2026-12-21: "add Rig like roblox studio Rig but in this studio's rig ... two types of Rig one is DPS rig
   ... and the other is normal rig and both rig can also set health ... "inf""): { rg: 'd' a DPS Rig | 'n' a Rig, x, y, z (its
   feet), yaw, n?: its Name, dn?: the name over its head, hp? / mhp?: its Health / MaxHealth (a number, or 'inf'), c?: [skin,
   shirt, pants], rs?: seconds till it stands again once it's down (0: never), p?: what it's in }. In the game: rigs.js */
const sdIsRig = v => !!v && !Array.isArray(v) && (v.rg === 'd' || v.rg === 'n');
/* a service, as Roblox Studio's Explorer has them: the StarterGui (their ask, 2026-12-21: "add every UI roblox studio have"),
   Lighting (their ask, 2026-12-22: "make the lighting settings the same as roblox studio"): one item each, { u: its key, its
   properties, k: what's in it } (instances.js's schema, t: svc). A map without one of them has it here all the same (Studio
   .fillSvcs: an id of its own, SD_SVC_ID), kept from its first change on */
const sdIsSvc = v => !!v && !Array.isArray(v) && typeof v.u === 'string';
const SD_SVC_ID = u => 'svc' + u;
const sdSvcName = v => INST_K.svcs[v.u] || v.u;
/** can it have objects in it: a part, a service, and (their ask, 2026-12-22: scripts) a Model, a Folder, a rig */
const sdHolds = v => sdIsPart(v) || sdIsSvc(v) || sdIsGroup(v) || sdIsRig(v);
/** can parts, Models and the rest be in it (what they say they're in, their p): a Model, a Folder, and (their ask, 2026-12-23: a character's a Model) a Rig */
const sdHasItems = v => sdIsGroup(v) || sdIsRig(v);
/** a thing with a spot of its own (it moves and turns, it doesn't scale): a start or a rig */
const sdIsSpot = v => sdIsStart(v) || sdIsRig(v);
/** the rigs' own: a DPS Rig as the one in their video (lilac, Health "inf"), a Rig as Roblox's Rig Builder's
    (grey, 100 Health) */
const SD_RIGS = {
  d: { n: 'DPS Rig', ic: 'rigdps', hp: 'inf', mhp: 'inf', c: ['#8f45d6', '#8f45d6', '#8f45d6'] },          // (lilac all over, as their video's; it flashes when it's hit)
  n: { n: 'Rig', ic: 'rig', hp: 100, mhp: 100, c: ['#a3a2a5', '#a3a2a5', '#a3a2a5'] }
};
const SD_RIG_RS = 3;            // seconds till a rig that's down stands again (its RespawnTime: 0, never)
/** a rig's Health, MaxHealth as a number (inf: Infinity) */
const sdHp = (x, d) => (x === 'inf' ? Infinity : typeof x === 'number' && Number.isFinite(x) ? x : d);
/** what it's in (a Model's or a Folder's id), or null: the Workspace */
const sdParent = v => (Array.isArray(v) ? (v[12] && typeof v[12].p === 'string' ? v[12].p : null) : v && typeof v.p === 'string' ? v.p : null);
/** it (a copy), in pid (null: the Workspace) */
function sdWithParent(v, pid) {
  if (sdIsPart(v)) return sdWithProps(v, { p: pid || null });
  const n = Object.assign({}, v);
  if (pid) n.p = pid; else delete n.p;
  return n;
}
const SD_GROUPS = { m: { n: 'Model', ic: 'model' }, f: { n: 'Folder', ic: 'folder' } };
/* a map's own settings (their ask, 2026-12-21: "make anything editable"), in its theme, each with its kind (col: a colour,
   num: lo..hi, studs: a length in units shown in studs, bool) and what it is when the map doesn't say. The Workspace's
   Properties show them; old: a map's light from before Lighting was a service with Roblox's own properties (their ask,
   2026-12-22: "I dont want the Map's settings in the lighting's properties"), kept, not shown: lighting.js ofTheme makes
   Lighting's out of them. The server's sdMeta checks the same (SD_THEME there) */
const SD_THEME = {
  skyTop: { n: 'Sky Top', k: 'col', d: '#4a86d8' },
  skyHorizon: { n: 'Sky Horizon', k: 'col', d: '#dbe8f5' },
  ground: { n: 'Baseplate', k: 'col', d: '#bfc2c0' },
  clouds: { n: 'Default Clouds', k: 'bool', d: true },
  fog: { old: 1, k: 'col', d: '' },
  fogNear: { old: 1, k: 'studs', lo: 0, hi: 2000, d: 80 },
  fogFar: { old: 1, k: 'studs', lo: 10, hi: 4000, d: 210 },
  sun: { old: 1, k: 'num', lo: 0, hi: 6, d: 2 },
  hemi: { old: 1, k: 'num', lo: 0, hi: 3, d: 0.55 },
  hemiSky: { old: 1, k: 'col', d: '#d6e6ff' },
  hemiGround: { old: 1, k: 'col', d: '#c6c4bf' },
  roofShadow: { n: 'Roof Shadows', k: 'bool', d: false }
};
/** a theme with only what the Studio edits (sunDir and the rest a built-in map has are kept too) */
function sdThemeOf(th) {
  const o = {};
  for (const [k, f] of Object.entries(SD_THEME)) {
    const v = th[k];
    if (v === undefined || v === null || v === '') continue;
    if (f.k === 'col' && typeof v === 'string') o[k] = v.toLowerCase();
    else if (f.k === 'bool') { if (!!v !== f.d) o[k] = !!v; }
    else if (typeof v === 'number' && Number.isFinite(v)) o[k] = clamp(v, f.lo, f.hi);
  }
  if (Array.isArray(th.sunDir) && th.sunDir.length === 3 && th.sunDir.every(Number.isFinite)) o.sunDir = th.sunDir.slice();
  return o;
}
const sdNewId = () => Math.random().toString(36).slice(2, 8) + (Studio.idN++).toString(36);
const sdR = v => Math.round(v * 1000) / 1000;
/** the lengths in a part's objects that a Model's Scale makes bigger with it (Roblox's does): their properties, by class */
const SD_SCALES = { BillboardGui: ['sz', 'off'], PointLight: ['rg'], SpotLight: ['rg'], SurfaceLight: ['rg'], Attachment: ['pos'], Weld: ['c0', 'c1'], Motor6D: ['c0', 'c1'] };
/** an angle in degrees as a part keeps it: -180 up to 180, to a thousandth (the server's sdDeg is the same) */
const sdDeg = n => { let a = ((n % 360) + 360) % 360; if (a > 180) a -= 360; a = Math.round(a * 1000) / 1000; return a === -180 ? 180 : a || 0; };
/** a part's Orientation ([x, y, z] degrees), or null: not turned */
const sdOri = v => (sdIsPart(v) && Array.isArray(v[11]) ? v[11] : null);
const _sdE = new THREE.Euler();
/** a part's rotation as a quaternion (into q): its Orientation, Roblox's order (y, then x, then z: three.js's 'YXZ') */
function sdQuat(v, q) {
  const o = sdOri(v);
  q = q || new THREE.Quaternion();
  return o ? q.setFromEuler(_sdE.set(o[0] * PART_D2R, o[1] * PART_D2R, o[2] * PART_D2R, 'YXZ')) : q.identity();
}
/** a part as it's kept: what's at its default left off its end (no properties, then no turn, then no name; one that's
    there with one after it left empty: '' a name, 0 a turn) */
function sdPack(n) {
  const pr = n[12] && typeof n[12] === 'object' && Object.keys(n[12]).length ? n[12] : null, o = Array.isArray(n[11]) ? n[11] : null, nm = typeof n[10] === 'string' ? n[10] : '';
  n.length = 10;
  if (nm || o || pr) n[10] = nm;
  if (o || pr) n[11] = o || 0;
  if (pr) n[12] = pr;
  return n;
}
/** a part's other properties (its 13th entry: world.js partProps): shape s, Transparency t, Reflectance r, Cast shadow cs
    (0: off), Locked l (1); {} when it has none */
const sdProps = v => (sdIsPart(v) && v[12] && typeof v[12] === 'object' ? v[12] : {});
/** a part (a copy) with some of those changed (null: back to the default, left out) */
function sdWithProps(v, patch) {
  const n = v.slice(), pr = Object.assign({}, sdProps(v));
  for (const k in patch) { const x = patch[k]; if (x === null || x === undefined) delete pr[k]; else pr[k] = x; }
  if (pr.s === 'block') delete pr.s;
  if (pr.r === 0) delete pr.r;
  if (pr.cs === 1) delete pr.cs;
  if (!pr.l) delete pr.l;
  if (pr.a !== 0) delete pr.a;                 // (Anchored: the default; a: 0, it falls, physics.js)
  if (!SD_CLASSES[pr.cn]) delete pr.cn;         // (its ClassName: a Part, a RangeDoor, a QueuePad, a QueueScreen)
  for (const k of SD_CLASS_KEYS) if (!pr.cn || !SD_CLASSES[pr.cn].includes(k)) delete pr[k];
  if (pr.qt === 0) delete pr.qt;
  if (pr.qg !== 0) delete pr.qg;
  if (pr.qf === 'F') delete pr.qf;
  if (pr.fov === 70) delete pr.fov;          // (a ThumbnailCamera's FieldOfView: Roblox's 70 the default)
  n[12] = pr;
  return sdPack(n);
}
/** a part, a Model, a Folder or a Rig (a copy) with the Tags and Attributes of m, none where it has none */
function sdWithMarks(v, m) {
  const k = instMarks(m, {});
  if (sdIsPart(v)) return sdWithProps(v, { tags: k.tags, attrs: k.attrs });
  return instMarks(k, Object.assign({}, v));
}
/** a big change's ops as the server takes them: 2000 at most and 1 MB a message (server.js sdOps, SD_MSG); more than that and it had
    none of them, without a word. Most changes: one piece */
function sdPieces(ops) {
  const out = [[]];
  let n = 0;
  for (const op of ops) {
    const s = JSON.stringify(op), l = s.length + (s.match(/[^\x00-\x7f]/g) || []).length * 2;          // (in bytes)
    if (out[out.length - 1].length >= 1500 || (n + l > 400000 && n)) { out.push([]); n = 0; }
    out[out.length - 1].push(op); n += l;
  }
  return out;
}
/** a part (a copy) with Orientation o (degrees): none kept while it's 0, 0, 0 */
function sdWithOri(v, o) {
  const n = v.slice(), a = o.map(sdDeg);
  n[11] = a.some(x => x !== 0) ? a : 0;
  return sdPack(n);
}
/** a part (a copy) turned to q */
function sdWithQuat(v, q) {
  _sdE.setFromQuaternion(q, 'YXZ');
  return sdWithOri(v, [_sdE.x / PART_D2R, _sdE.y / PART_D2R, _sdE.z / PART_D2R]);
}
/** a part (a copy) named (empty: no name) */
function sdWithName(v, name) {
  const n = v.slice();
  n[10] = name || '';
  return sdPack(n);
}

/* the selection's lines (their ask, 2026-12-21: "highlight thicker ... when hover on it ... stick on the part instead of float
   and I dont want the hightlight's line that is behind get visible"): each edge a strip so many screen pixels wide, right on
   the part's edges, hidden where the part (or anything) is in front of it. Its ends pulled a hair toward the camera, so the
   part's own faces don't hide the edges they meet at */
const SD_LINE_U = { res: { value: new THREE.Vector2(1, 1) } };
const SD_LINE_VS = `
uniform vec2 res; uniform float width;
attribute vec3 other; attribute float side;
void main() {
  vec4 va = modelViewMatrix * vec4(position, 1.0), vb = modelViewMatrix * vec4(other, 1.0);
  float nz = -0.05;
  if (va.z > nz && vb.z > nz) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  if (va.z > nz) va = mix(va, vb, (va.z - nz) / (va.z - vb.z));
  if (vb.z > nz) vb = mix(vb, va, (vb.z - nz) / (vb.z - va.z));
  va.xyz *= 0.9993; vb.xyz *= 0.9993;
  vec4 a = projectionMatrix * va, b = projectionMatrix * vb;
  vec2 sa = a.xy / a.w * res, sb = b.xy / b.w * res, d = sb - sa;
  float L = length(d);
  vec2 u = L > 1e-5 ? d / L : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  a.xy += (n * side - u * 0.5) * width / res * a.w;
  gl_Position = a;
}`;
const SD_LINE_FS = `uniform vec3 col; uniform float op; void main() { gl_FragColor = vec4(col, op); }`;
/** edges (pos: [ax, ay, az, bx, by, bz, ...]) drawn px screen pixels wide in colour col */
function sdLines(pos, col, px, op) {
  const n = pos.length / 6, P = new Float32Array(n * 12), O = new Float32Array(n * 12), S = new Float32Array(n * 4), I = [];
  for (let i = 0; i < n; i++) {
    const a = pos.slice(i * 6, i * 6 + 3), b = pos.slice(i * 6 + 3, i * 6 + 6);
    [[a, b, 1], [a, b, -1], [b, a, -1], [b, a, 1]].forEach(([p, o, sd], j) => { P.set(p, i * 12 + j * 3); O.set(o, i * 12 + j * 3); S[i * 4 + j] = sd; });
    const k = i * 4;
    I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('other', new THREE.BufferAttribute(O, 3));
  g.setAttribute('side', new THREE.BufferAttribute(S, 1));
  g.setIndex(I);
  const dpr = World.renderer ? World.renderer.getPixelRatio() : 1;
  const m = new THREE.ShaderMaterial({ vertexShader: SD_LINE_VS, fragmentShader: SD_LINE_FS, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    uniforms: { res: SD_LINE_U.res, width: { value: px * dpr }, col: { value: new THREE.Color(col) }, op: { value: op === undefined ? 1 : op } } });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 998; mesh.userData.own = true;
  return mesh;
}
/** Show Orientation's front mark: a blue disc with an F on it (one picture for all) */
let _sdFTex = null;
function sdFrontTex() {
  if (_sdFTex) return _sdFTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1f7bff'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '700 78px Fredoka, Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('F', 64, 68);
  _sdFTex = new THREE.CanvasTexture(c); _sdFTex.encoding = THREE.sRGBEncoding;
  return _sdFTex;
}
/** a map as the file Export saves (game/maps/<id>.json): the parts and items one a line, so it reads (and its changes show) */
function sdMapFile(file) {
  const rows = a => '[\n' + a.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n ]';
  const o = Object.assign({}, file, { def: Object.assign({}, file.def, { boxes: '@@B' }), studio: Object.assign({}, file.studio, { items: '@@I' }) });
  return JSON.stringify(o, null, 1).replace('"@@B"', () => rows(file.def.boxes)).replace('"@@I"', () => rows(file.studio.items)) + '\n';
}
/** this browser's own store (IndexedDB) of what it keeps that isn't text: the game folder Export saves into */
function sdIdb(op, key, val) {
  return new Promise(res => {
    let rq;
    try { rq = indexedDB.open('webrivals-studio', 1); } catch (e) { res(null); return; }
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onerror = () => res(null);
    rq.onsuccess = () => {
      try {
        const tx = rq.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('kv');
        const r = op === 'get' ? st.get(key) : op === 'del' ? st.delete(key) : st.put(val, key);
        r.onsuccess = () => res(op === 'get' ? r.result || null : true);
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    };
  });
}

const Studio = {
  on: false,              // in the studio (G.state 'studio')
  id: null, base: null, live: false, opening: null,
  meta: null, metaDoc: null,          // the map's settings: yours (view) and the server's
  doc: new Map(),         // the parts and starts as the server has them, in its order: id -> value
  pend: [],               // your changes not back from the server yet: [{ seq, ops }]
  view: new Map(),        // what you see: doc, yours on top
  seq: 0, idN: 1, rev: 0, saved: true,
  edits: 0,               // how often the view has changed: yours or anyone's (rbx_edit.js: is a command's copy of the map still right?)
  sel: [],                // your selection (ids)
  tool: 'select', snap: 0.5, turnSnap: 15, speed: 1, local: false,
  autoAlign: true,        // (their ask, 2026-12-21: a part dragged in the 3D view rests on what's under the pointer; off: it slides at its own height)
  hover: null, hoverT: 0, ovDirty: false,
  showOri: new Set(),     // parts whose Front and Up are shown (the Explorer's Show Orientation)
  rigViews: new Map(),    // the rigs drawn while you edit: id -> { a (an Agent), key }
  snapV: 0.5, turnV: 15,  // (the snap boxes' numbers, kept while the tick's off: SD_SNAPBOX)
  cam: { x: 0, y: 20, z: 40, yaw: 0, pitch: -0.5 },
  keys: new Set(),
  who: new Map(),         // the others editing: their id -> { name, c, colors, cam: [x, y, z, yaw, pitch], sel, at, mesh, tag, box }
  me: '#3d8bff',          // your colour (the server's pick)
  hist: [], fut: [], clip: null,
  drag: null,             // a handle or a box being dragged
  testing: false,
  dirty: false, buildT: 0, camT: 0, camSent: '',
  // touch: the fingers on the 3D view, the joystick's finger and its push (x right, y forward), Up / Down held, Multi, Box
  fingers: new Map(), tStick: null, stickV: { x: 0, y: 0 }, tUpDown: 0, tMulti: false, tBox: false, pinch: null, lastTap: null,

  canUse() { return Net.online && Account.isAdmin(); },

  init() {
    const v = new THREE.Vector3();
    this._v = v; this._ray = new THREE.Raycaster(); this._q = new THREE.Quaternion(); this._gq = new THREE.Quaternion();
    addEventListener('keydown', e => this.key(e, true), true);
    addEventListener('keyup', e => this.key(e, false), true);
    addEventListener('blur', () => { this.keys.clear(); this.tUpDown = 0; });
    const cv = $('game-canvas');
    cv.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.moveP(e));
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', e => this.up(e));
    this.loadSnaps();
    StudioUI.init(); SdLive.init();
    SdObj.init();                         // (what's in a part and on the screen, worked in the 3D view: studioobj.js)
  },
  /** a snap step set (f: 'turn' or 'snap'; SD_SNAPBOX): a number (0: off, the box's own kept), or the tick (on) */
  setSnap(f, n, on) {
    const b = SD_SNAPBOX[f];
    if (!b) return;
    if (typeof n === 'number' && Number.isFinite(n)) {        // (n: in the box's unit, studs for Move)
      if (n <= 0) this[b.on] = 0;
      else { const p = 10 ** b.dp; this[b.v] = this[b.on] = Math.round(clamp(n, b.min, b.max) * p) / p / b.k; }
    } else if (typeof on === 'boolean') this[b.on] = on ? this[b.v] : 0;
    this.saveSnaps();
  },
  saveSnaps() {
    try { localStorage.setItem('bloxarena.sdsnap', JSON.stringify({ snap: this.snap, turnSnap: this.turnSnap, snapV: this.snapV, turnV: this.turnV, align: this.autoAlign })); } catch (e) { /* ignore */ }
  },
  /** Auto Align on or off (the Model tab's Snap to Grid; kept, as the snaps are) */
  setAlign(on) { this.autoAlign = !!on; this.saveSnaps(); StudioUI.renderRibbon(); StudioUI.status(); StudioUI.out(`Auto Align ${this.autoAlign ? 'on: a part you drag rests on what\'s under the pointer' : 'off: a part you drag slides at its own height'}.`); },
  /** the snap steps as you left them (Roblox Studio keeps its own) */
  loadSnaps() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem('bloxarena.sdsnap') || 'null'); } catch (e) { /* ignore */ }
    if (!o || typeof o !== 'object') return;
    if (typeof o.align === 'boolean') this.autoAlign = o.align;
    for (const b of Object.values(SD_SNAPBOX)) {
      const v = +o[b.v], on = +o[b.on];
      if (Number.isFinite(v) && v >= b.min / b.k - 1e-9 && v <= b.max / b.k) this[b.v] = v;
      if (Number.isFinite(on)) this[b.on] = on > 0 ? this[b.v] : 0;
    }
  },

  // ---------------------------------------------------------------- the server
  onNet(m) {
    switch (m.t) {
      case 'sd_open': this.onOpen(m); break;
      case 'sd_op': this.onOp(m); break;
      case 'sd_cam': { const w = this.who.get(m.by); if (w) w.cam = m.c; break; }
      case 'sd_sel': { const w = this.who.get(m.by); if (w) { w.sel = m.s || []; this.dirty = true; } break; }
      case 'sd_who': this.onWho(m); break;
      case 'sd_saved': this.saved = true; StudioUI.status(); StudioUI.histSaved(); break;
      case 'sd_hist': StudioUI.onHist(m); break;
      case 'sd_reset': this.onReset(m); break;
      case 'sd_export': this.onExport(m); break;
      case 'sd_chat': StudioUI.onChat(m); break;
      case 'sd_err': Sfx.play('empty', 0.6); StudioUI.flash(String(m.text || 'Something went wrong.'), 'err'); StudioPage.fail(String(m.text || '')); break;
      case 'sd_gone': if (this.on && m.id === this.id) this.leave(true, `${m.by} deleted this map.`); break;
    }
  },
  /** open a map: a draft there already, or one to start (init: { meta, items, base }) */
  open(id, init) {
    if (!this.canUse()) { UI.toast('The Map Studio is for the Owner and admins, online.'); return; }
    if (G.state !== 'lobby' || Match.vote || Net.match) { UI.toast('Go back to the lobby first.'); return; }
    this.opening = id;
    Net.send(init ? { t: 'sd_open', id, init } : { t: 'sd_open', id });
  },
  /** a built-in map as a draft's start: its parts and starts under new ids */
  initFrom(map) {
    // (one from the game's maps folder (mapstore.js files): the Studio's own items it was exported with, exactly)
    const base = MapStore.built[map.id] ? map.id : null;
    if (map.studio && Array.isArray(map.studio.items) && map.studio.items.length) {
      const m = map.studio.meta && typeof map.studio.meta === 'object' ? map.studio.meta : { name: map.name, theme: {} };
      return { base, meta: JSON.parse(JSON.stringify(m)), items: JSON.parse(JSON.stringify(map.studio.items)) };
    }
    const items = [], models = new Map();
    // (each colour as #rrggbb, each size at least 0.01: what the server takes)
    for (const b of map.boxes) {
      const v = [b[0], b[1], b[2], Math.max(0.01, b[3]), Math.max(0.01, b[4]), Math.max(0.01, b[5]), '#' + new THREE.Color(b[6]).getHexString(), b[7] || 'stud', b[8] !== false, b[9] || 0];
      // (its name, its turn, its own properties and what's in it (a sign's SurfaceGui, the avatar booth's prompt) with it)
      let n = Array.isArray(b[11]) ? sdWithOri(v, b[11]) : v;
      if (typeof b[10] === 'string' && b[10]) n = sdWithName(n, b[10]);
      if (b[12] && typeof b[12] === 'object') {
        const pr = JSON.parse(JSON.stringify(b[12]));
        if (pr.k) { const k = instPackList(pr.k); pr.k = k.length ? k : null; }      // (as the server keeps them: instances.js)
        // (g: a built-in map's Model it's in, by name (maps.js rangeEntrance): one Model here)
        if (typeof pr.g === 'string' && pr.g) {
          if (!models.has(pr.g)) { const gid = sdNewId(); models.set(pr.g, gid); items.push([gid, { g: 'm', n: pr.g.slice(0, 32) }]); }
          pr.p = models.get(pr.g);
        }
        pr.g = null;
        n = sdWithProps(n, pr);
      }
      items.push([sdNewId(), n]);
    }
    const sp = map.spawns || {};
    for (const [k, list] of [['a', sp.a], ['b', sp.b], ['c', sp.c], ['d', sp.d], ['f', sp.ffa]]) for (const s of list || []) items.push([sdNewId(), { sp: k, x: s.x, y: s.y || 0, z: s.z, yaw: s.yaw || 0 }]);
    // (the lobby, the range: where people appear, a start of no side's. Published, a place's first start is that: mapstore.js place)
    const s1 = map.spawn;
    if (s1 && !map.spawns) items.push([sdNewId(), { sp: 'f', x: s1.x, y: s1.y || 0, z: s1.z, yaw: s1.yaw || 0 }]);
    // a built-in map kept you in by its size (World's edge); a map from the Studio has no edge of its own (their ask,
    // 2026-12-17: "admin can just make invisible wall"), so that edge comes in as four walls you can't see, Locked, that
    // you can move or take away (the Explorer)
    if (!map.open && Array.isArray(map.size)) {
      const hx = map.size[0] / 2, hz = map.size[1] / 2, T = 2, Hh = SD_EDGE_H;
      for (const [x, z, sx, sz, n] of [[0, -hz - T / 2, 2 * hx + 2 * T, T, 'North'], [0, hz + T / 2, 2 * hx + 2 * T, T, 'South'], [-hx - T / 2, 0, T, 2 * hz, 'West'], [hx + T / 2, 0, T, 2 * hz, 'East']])
        items.push([sdNewId(), [x, Hh / 2 - 2, z, sx, Hh, sz, '#ffffff', 'smooth', true, 0, 'Invisible Wall ' + n, 0, { t: 1, l: 1 }]]);
    }
    // (its rigs and its ScreenGuis, a published one's: rigs.js, instances.js)
    for (const r of Array.isArray(map.rigs) ? map.rigs : []) {
      const o = { rg: r.t === 'd' ? 'd' : 'n', x: r.x, y: r.y || 0, z: r.z, yaw: r.yaw || 0 };
      for (const k of ['n', 'dn', 'hp', 'mhp', 'c', 'rs', 'k', 'rm']) if (r[k] !== undefined) o[k] = r[k];
      items.push([sdNewId(), o]);
    }
    if (Array.isArray(map.ui) && map.ui.length) { const k = instPackList(map.ui, 'sgui'); if (k.length) items.push([SD_SVC_ID('sgui'), { u: 'sgui', k }]); }
    // (its Lighting; a map without one: what its theme says, fillSvcs)
    if (map.light) items.push([SD_SVC_ID('light'), INST_K.svc(Object.assign({}, map.light, { u: 'light' }), true)]);
    // (its services, with their scripts: instances.js instTree)
    for (const x of map.tree && Array.isArray(map.tree.s) ? map.tree.s : []) { const n = INST_K.svc(x, true); if (n) items.push([SD_SVC_ID(n.u), n]); }
    // (its Gravity, its walk and jump: with no scripts they come on their own)
    if (map.start) for (const [u, keys] of [['ws', ['gv']], ['splayer', ['ws', 'jh']]]) {
      const had = items.find(([id]) => id === SD_SVC_ID(u)), o = { u };
      for (const k of keys) if (map.start[k] !== undefined) o[k] = map.start[k];
      if (!had && Object.keys(o).length > 1) items.push([SD_SVC_ID(u), INST_K.svc(o, true)]);
    }
    const th = Object.assign({ skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' }, map.theme);
    return { base, meta: { name: map.name, theme: sdThemeOf(th) }, items };
  },
  /** a new map's start: a floor, walls round it, five starts a side. (No size to pick: build as far out as you like, their
      ask, 2026-12-17; these are parts like any other) */
  initNew(name) {
    const s = SD_NEW_SIZE, h = s / 2, items = [], P = '#c4cad2', Wc = '#eef0f3';
    const add = v => items.push([sdNewId(), v]);
    add([0, 0.015, 0, s, 0.03, s, P, 'tile', false, 0, 'Floor']);
    for (const [x, z, sx, sz] of [[0, -h - 1, s + 4, 2], [0, h + 1, s + 4, 2], [-h - 1, 0, 2, s], [h + 1, 0, 2, s]]) add([x, 4, z, sx, 8, sz, Wc, 'tile', true, 0, 'Wall']);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 3.4;
      add({ sp: 'a', x, y: 0, z: -h + 5, yaw: Math.PI });
      add({ sp: 'b', x, y: 0, z: h - 5, yaw: 0 });
    }
    items.push([SD_SVC_ID('light'), { u: 'light' }]);          // (its Lighting: every property at its default, instances.js)
    return { base: null, meta: { name, theme: { skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' } }, items };
  },
  onOpen(m) {
    if (!this.canUse()) return;
    this.opening = null;
    this.id = m.id; this.base = m.base || null; this.live = !!m.live; this.rev = m.rev | 0;
    this.doc = new Map(Array.isArray(m.items) ? m.items : []);
    this.metaDoc = m.meta; this.meta = m.meta;
    SdCode.leave(); RbxEdit.close();
    this.pend = []; this.view = this.fillSvcs(new Map(this.doc)); this.sel = []; this.hist = []; this.fut = []; this.saved = true;
    StudioUI.setHist(m.log, m.made);
    this.me = m.me || '#3d8bff';
    for (const w of this.who.values()) this.dropWho(w);
    this.who.clear();
    if (!this.on) this.enter(); else { this.loadWorld(); StudioUI.renderRibbon(); }
    setTimeout(() => { if (this.on) Physics.load(); }, 1500);      // (what loose parts are worked out with: there by the time Play is pressed)
    for (const w of m.who || []) if (w.id !== Net.id) this.addWho(w);
    StudioUI.render(); StudioUI.renderWho();
    if (this.who.size) Chat.system(`Editing with ${[...this.who.values()].map(w => w.name).join(', ')}.`);
    const b = this.base && MapStore.built[this.base];
    if (b) {
      // (the game's own map it was made from, as items: the server keeps it for the website's History, Original: server.js
      // sdOrigSnap. Once a session a map)
      this.origSent = this.origSent || new Set();
      if (!this.origSent.has(this.base)) { this.origSent.add(this.base); Net.send({ t: 'sd_origsnap', base: this.base, init: this.initFrom(b) }); }
      // (History's Original on the website, when the server hadn't it yet: done here, as it asked)
      if (typeof StudioPage !== 'undefined' && StudioPage.wantOrig) {
        StudioPage.wantOrig = false;
        Net.send({ t: 'sd_orig', init: this.initFrom(b) });
        StudioUI.flash(`Restoring the original ${b.name}…`);
      }
    }
  },
  /** someone's changes came back from the server (yours too: then they're off your pending list) */
  onOp(m) {
    if (!this.on) return;
    let meta = null;
    for (const op of m.ops || []) {
      if (op[0] === 'a') this.doc.set(op[1], op[2]);
      else if (op[0] === 's') { if (this.doc.has(op[1])) this.doc.set(op[1], op[2]); }
      else if (op[0] === 'd') this.doc.delete(op[1]);
      else if (op[0] === 'k') { const n = this.doc.has(op[1]) && INST_K.set(this.doc.get(op[1]), op[2], op[3], op[4]); if (n) this.doc.set(op[1], n); }
      else if (op[0] === 'm') meta = op[1];
    }
    if (meta) this.metaDoc = meta;
    this.rev = m.rev | 0;
    if (m.by === Net.id) this.pend = this.pend.filter(p => p.seq !== m.seq);
    if (m.ops && m.ops.length) this.saved = false;
    this.refreshView(!!meta, m.ops && m.ops.every(op => op[0] === 'k'));
  },
  /** someone restored the map to how it was at a point in its history (their ask, 2026-12-21: "I want the history
      restoreable"): the whole map as the server has it now. Undo can't reach back past it (restoring again can) */
  onReset(m) {
    if (!this.on || m.id !== this.id) return;
    if (this.drag) { this.drag = null; StudioUI.turnTip(null); }
    this.doc = new Map(Array.isArray(m.items) ? m.items : []);
    this.metaDoc = m.meta; this.meta = m.meta; this.rev = m.rev | 0;
    this.pend = []; this.hist = []; this.fut = []; this.obj = null;
    this.view = this.fillSvcs(new Map(this.doc));
    this.sel = this.sel.filter(id => this.view.has(id));
    this.saved = false;
    this.loadWorld();
    StudioUI.renderTop(); StudioUI.render();
    const was = m.orig && MapStore.built[m.orig];
    StudioUI.flash(was ? `${m.by || 'Someone'} put the map back to the game's own ${was.name}.` : `${m.by || 'Someone'} restored the map to how it was ${m.when ? sduWhen(m.when) : 'earlier'}.`, 'warn');
  },
  /** the view again: the server's map, your changes still on their way laid on top */
  refreshView(metaChanged, srcOnly) {
    const v = new Map(this.doc);
    let meta = this.metaDoc;
    for (const p of this.pend) meta = this.applyOps(v, p.ops) || meta;
    const oldTheme = this.meta && JSON.stringify(this.meta.theme);
    this.view = v; this.meta = meta; this.edits++;
    this.fillSvcs(v);
    this.sel = this.sel.filter(id => v.has(id));
    if (metaChanged && JSON.stringify(meta.theme) !== oldTheme) this.loadWorld();
    else if (!srcOnly) this.dirty = true;          // (a script's text: nothing in the 3D view to draw again)
    if (srcOnly) { SdCode.sync(); StudioUI.renderProps(); return; }
    StudioUI.render();
  },
  /** every service there is, in the view v: one the map hasn't is put in it as it'd be (Lighting: what the map's old settings
      made of it), under its own id. It's the map's from its first change on (put) */
  fillSvcs(v) {
    const have = new Set();
    for (const [id, x] of v) {
      if (sdIsSvc(x)) have.add(x.u);
      // (a ThumbnailCamera from before Cameras (2026-12-22): a Camera of that Name)
      else if (sdIsPart(x) && x[12] && x[12].cn === 'ThumbnailCamera') v.set(id, sdWithName(sdWithProps(x, { cn: 'Camera', fov: x[12].fov }), 'ThumbnailCamera'));
    }
    this.bare = new Set();
    for (const u of Object.keys(INST_K.svcs)) {
      if (have.has(u)) continue;
      v.set(SD_SVC_ID(u), u === 'light' ? INST_K.svc(Object.assign({ u }, Lighting.ofTheme(this.meta && this.meta.theme)), true) : { u });
      this.bare.add(SD_SVC_ID(u));
    }
    return v;
  },
  /** the service u ('sgui', 'light'): [its id, it] */
  svc(u) { const own = this.view.get(SD_SVC_ID(u)); if (own && own.u === u) return [SD_SVC_ID(u), own]; for (const [id, v] of this.view) if (sdIsSvc(v) && v.u === u) return [id, v]; return null; },
  /** a script's Source (at path in item id) as it's typed: only that sent, so what someone else does to the rest of the same service
      stays; not on the Undo list (the script editor has its own: studiocode.js) */
  setSrc(id, path, text, st, on) { this.commit([['k', id, path, 'src', text, on]], st ? 1 : 0); },          // (on: the version it was typed on: server.js sdTyped)
  /** what an Undo puts back, with every script that's still there as it's written now: Undo isn't for what's typed in them. One that a
      command wrote (rbx_edit.js), nothing typed in it since: as it was before. was: what's taken back */
  keepSrc(v, now, was) {
    const has = l => (l || []).some(o => INST_SCRIPTS.includes(o.c) || has(o.k));
    if (!v || !now || !sdHolds(v) || !has(Inst.kids(v))) return v;
    const srcs = x => { const m = new Map(), walk = l => { for (const o of l || []) { if (INST_SCRIPTS.includes(o.c)) m.set(o.i, o.src); walk(o.k); } }; if (x && sdHolds(x)) walk(Inst.kids(x)); return m; };
    const src = srcs(now), did = srcs(was), n = JSON.parse(JSON.stringify(v));
    const put = l => { for (const o of l || []) { if (INST_SCRIPTS.includes(o.c) && src.has(o.i)) { const s = src.get(o.i); if (!did.has(o.i) || did.get(o.i) !== s) { if (s === undefined) delete o.src; else o.src = s; } } put(o.k); } };
    put(Inst.kids(n));
    return n;
  },
  /** the service selected (just it, no object in it), as an object Properties can show: { kid, v, id }; else null */
  svcNow() {
    const id = this.sel.length === 1 && !this.objNow() ? this.sel[0] : null, v = id && this.view.get(id);
    return sdIsSvc(v) ? { kid: Object.assign({}, v, { c: sdSvcName(v), i: id }), v, id, svc: true } : null;
  },
  applyOps(map, ops) {
    let meta = null;
    for (const op of ops) {
      if (op[0] === 'a') map.set(op[1], op[2]);
      else if (op[0] === 's') { if (map.has(op[1])) map.set(op[1], op[2]); }
      else if (op[0] === 'd') map.delete(op[1]);
      else if (op[0] === 'k') { const n = map.has(op[1]) && INST_K.set(map.get(op[1]), op[2], op[3], op[4]); if (n) map.set(op[1], n); }
      else if (op[0] === 'm') {
        // (a Lighting field set to null: back to the game's own, so it's taken out)
        const th = Object.assign({}, (meta || this.meta).theme, op[1].theme || {});
        for (const k of Object.keys(th)) if (th[k] === null) delete th[k];
        meta = Object.assign({}, meta || this.meta, op[1], { theme: th });
      }
    }
    return meta;
  },
  /** your changes: in your view at once, off to the server. st: how many steps they are for the map's history (one an
      Undo-able change; a drag's stream as it moves is none, its end is one) */
  commit(ops, st) {
    if (!ops.length) return;
    const meta = this.applyOps(this.view, ops);
    this.saved = false; this.edits++;
    sdPieces(ops).forEach((l, i) => { const seq = ++this.seq; this.pend.push({ seq, ops: l }); Net.send({ t: 'sd_op', seq, ops: l, st: i ? 0 : st || 0 }); });
    if (meta) { const th = JSON.stringify(this.meta.theme) !== JSON.stringify(meta.theme); this.meta = meta; if (th) { for (const id of this.bare) this.view.delete(id); this.fillSvcs(this.view); this.loadWorld(); } }
    this.sel = this.sel.filter(id => this.view.has(id));
    if (ops.every(op => op[0] === 'k')) { StudioUI.renderProps(); return; }
    this.dirty = true;
    StudioUI.render();
  },
  /** changes ([[id, value or null: gone]]): yours, on the undo list (before: what to go back to, if not what's there now;
      quiet: no step in the history, a drag's stream put back as it was) */
  put(changes, opts) {
    const o = opts || {}, ops = [], before = [], one = !o.noHist && this.step1;
    // (a part joined to others by a Weld takes them along; a Weld changed puts its Part1 where it says: welds.js)
    if (!o.noHist && !o.quiet) changes = Welds.follow(changes, this.view, o.before);
    for (const [id, v] of changes) {
      const was = this.view.has(id) ? this.view.get(id) : null;
      before.push([id, o.before && o.before.has(id) ? o.before.get(id) : was]);
      if (v === null) { if (was !== null) ops.push(['d', id]); }
      else ops.push([was !== null && !sdIsSvc(v) ? 's' : 'a', id, v]);          // (a service: the map may not have had it yet)
    }
    // (a slider's still being dragged: with what it's done already, as it was before it)
    if (one && one.e) {
      for (const b of before) if (!one.e.before.some(x => x[0] === b[0])) one.e.before.push(b);
      for (const c of changes) { const i = one.e.after.findIndex(x => x[0] === c[0]); if (i >= 0) one.e.after[i] = c; else one.e.after.push(c); }
      this.commit(ops, 0);
      return;
    }
    if (!o.noHist) { const e = { before, after: changes.slice() }; this.hist.push(e); if (one) one.e = e; if (this.hist.length > 120) this.hist.shift(); this.fut = []; }
    this.commit(ops, o.quiet ? 0 : 1);
  },
  step1: null,
  /** all that's put from here on is one Undo and one step in the map's history (a slider dragged: studioui.js), till it's off */
  oneStep(on) { if (!on) this.step1 = null; else if (!this.step1) this.step1 = { e: null }; },
  putMeta(patch) {
    const before = { name: this.meta.name, theme: Object.assign({}, this.meta.theme) };
    // (a field it adds: null to go back to, its Undo taking it out again)
    if (patch.theme) for (const k of Object.keys(patch.theme)) if (!(k in before.theme)) before.theme[k] = null;
    this.hist.push({ mb: before, ma: patch }); this.fut = [];
    this.commit([['m', patch]], 1);
  },
  undo() {
    const e = this.hist.pop();
    if (!e) { UI.toast('Nothing to undo.'); return; }
    if (e.mb) this.commit([['m', e.mb]], 1); else { const did = new Map(e.after); this.put(e.before.filter(([id, v]) => v !== null || this.view.has(id)).map(([id, v]) => [id, this.keepSrc(v, this.view.get(id), did.get(id))]), { noHist: true }); }
    this.fut.push(e);
    Sfx.play('click', 0.4);
  },
  redo() {
    const e = this.fut.pop();
    if (!e) { UI.toast('Nothing to redo.'); return; }
    if (e.ma) this.commit([['m', e.ma]], 1); else { const did = new Map(e.before); this.put(e.after.map(([id, v]) => [id, this.keepSrc(v, this.view.get(id), did.get(id))]), { noHist: true }); }
    this.hist.push(e);
    Sfx.play('click', 0.4);
  },

  // ---------------------------------------------------------------- in and out
  /** the 3D view between the panels, in layout pixels: { x, y, w, h } (index.html: the ribbon's foot, .sdk's top; the status line;
      the docks' sizes, studiodock.js) */
  viewRect() {
    const z = UI.scale || 1, W = innerWidth / z, H = innerHeight / z, st = document.body.style, n = k => (StudioUI.panelsHidden ? 0 : parseFloat(st.getPropertyValue(k)) || 0);
    const l = n('--sd-lw'), r = n('--sd-rw'), b = n('--sd-bh') + n('--sd-ch');          // (--sd-ch: the Command Bar's, studiocmd.js)
    return { x: l, y: SD_VIEW_TOP, w: Math.max(1, W - l - r), h: Math.max(1, H - SD_VIEW_TOP - SD_VIEW_FOOT - b) };
  },
  enter() {
    UI.cover();
    Menus.clearUi();
    Lobby.exit();
    G.state = 'studio'; this.on = true; this.testing = false;
    Combat.ffa = false;
    FX.clearAll();
    const p = G.player;
    p.alive = false; p.rig.root.visible = false;
    G.agents = [p];
    G.cam.mode = 'tp';
    Input.unlock();
    UI.setHud('lobby'); UI.clearMatchHud();
    document.body.classList.add('in-studio');
    this.loadWorld();
    const sz = this.extent(), R = Math.min(240, Math.max(sz[0], sz[1]));
    Object.assign(this.cam, { x: 0, y: R * 0.42, z: R * 0.62, yaw: 0, pitch: -0.62 });
    this.giz = this.makeGizmo();
    World.scene.add(this.giz);
    this.tLetGo();
    SdObj.reset();
    StudioUI.enter();
    StudioPage.opened();
  },
  /** out: back to Create on the website (studiopage.js; quiet: the server's already let you go; why: what to say) */
  leave(quiet, why) {
    if (!this.on) return;
    if (this.testing) this.stopTest(true);
    this.wantPart(null);
    SdCode.leave(); SdCmd.leave();
    if (!quiet) Net.send({ t: 'sd_close' });
    this.on = false; this.id = null; this.drag = null;
    this.tLetGo();
    SdObj.off(); SdObj.reset();
    for (const w of this.who.values()) this.dropWho(w);
    this.who.clear();
    if (this.giz) { World.scene.remove(this.giz); this.giz = null; }
    this.clearOverlays();
    this.dropRigs();
    this.hover = null; this.showOri.clear();
    Inst.setScreen(null);
    document.body.classList.remove('in-studio');
    StudioUI.leave();
    if (StudioPage.on) { StudioPage.left(why); return; }
    UI.cover();
    Lobby.enter();
    Lobby.refreshStats();
  },
  /** how far out what's built reaches, each way from the middle, as a size ([x, z]: twice that, and a little): for the
      ground, the map's picture and where bots wander. Nothing stops anyone there (open: World.load) */
  extent() {
    let mx = 10, mz = 10;
    for (const v of this.view.values()) {
      if (sdIsPart(v)) {
        const pr = v[12], hide = pr && pr.t >= 1 && !v[8];
        if (hide) continue;
        const r = Array.isArray(v[11]) ? Math.hypot(v[3], v[4], v[5]) / 2 : 0;
        mx = Math.max(mx, Math.abs(v[0]) + (r || v[3] / 2)); mz = Math.max(mz, Math.abs(v[2]) + (r || v[5] / 2));
      } else if (sdIsSpot(v)) { mx = Math.max(mx, Math.abs(v.x) + 2); mz = Math.max(mz, Math.abs(v.z) + 2); }
    }
    return [Math.ceil(mx * 2 + 4), Math.ceil(mz * 2 + 4)];
  },
  /** the map as the game plays it (World.load, a test, Publish): the parts in order, the starts by side. all: with what its scripts would
      need though it has none (a test: studiolive.js) */
  def(all) {
    const boxes = [], ids = [], sp = { a: [], b: [], c: [], d: [], ffa: [] }, rigs = [], rigIds = [], ui = [];
    let light = null, start = null;
    for (const [id, v] of this.view) {
      if (sdIsPart(v)) { boxes.push(v); ids.push(id); }
      else if (sdIsStart(v)) sp[v.sp === 'f' ? 'ffa' : v.sp].push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw });
      else if (sdIsRig(v)) { const lk = rigLook(v); rigs.push(Object.assign({ t: v.rg }, v, lk ? { lk } : null)); rigIds.push(id); }
      else if (sdIsSvc(v)) { if (v.u === 'sgui') ui.push(...(v.k || [])); else if (v.u === 'light') light = v; else if (v.u === 'splayer' && (v.ws !== undefined || v.jh !== undefined)) start = Object.assign(start || {}, { ws: v.ws, jh: v.jh }); else if (v.u === 'ws' && v.gv !== undefined) start = Object.assign(start || {}, { gv: v.gv }); }
    }
    const tree = instTree(this.view, ids, [], rigIds, all);          // (null: no scripts in it)
    const m = this.meta;
    return { id: this.id, name: m.name, size: this.extent(), open: true, theme: m.theme, light, boxes, ids, loose: instLoose(this.view, ids, rigIds), pcam: m.pcam || null, spawns: { a: sp.a, b: sp.b, c: sp.c, d: sp.d, ffa: sp.ffa.length ? sp.ffa : sp.a.concat(sp.b) }, exits: [], waypoints: [[0, 0]], rigs, ui, tree, start };
  },
  loadWorld() {
    if (this.testing) { this.reload = true; return; }          // (someone's put the map back, or given it another sky, while you test it: once the test's over)
    const d = this.def();
    World.load(d);
    Inst.setScreen(d.ui);
    this.lastBoxes = d.boxes; this.litNow = JSON.stringify(d.light);
    this.overlay = new THREE.Group();
    World.mapGroup.add(this.overlay);
    this.dirty = true; this.buildT = 0;
  },
  /** the map drawn again (at most every 0.1 s: someone dragging sends a stream of changes) */
  rebuild() {
    this.dirty = false;
    const lifted = this.drag && this.drag.lift ? this.drag.lift : null;
    const boxes = [];
    for (const [id, v] of this.view) if (sdIsPart(v) && !(lifted && lifted.has(id))) boxes.push(v);
    const d = this.def(), lit = JSON.stringify(d.light);
    if (lit !== this.litNow) { this.litNow = lit; Lighting.set(d); }
    // (a Workspace Camera moved: what the ViewportFrames that see by it show)
    const cams = JSON.stringify(boxes.filter(isCam));
    if (cams !== this.camsNow) { if (this.camsNow !== undefined) { View3D.stale(); for (const e of Inst.tex.values()) { e.draw(); e.tex.needsUpdate = true; } Inst.screenDirty = true; } this.camsNow = cams; }
    World.setBoxes(boxes, false, null, lifted ? instLoose(new Map([...this.view, ...lifted])) : d.loose);
    Inst.setScreen(d.ui);
    this.drawOverlays();
  },
  clearOverlays() {
    if (!this.overlay) return;
    for (const c of this.overlay.children.slice()) { this.overlay.remove(c); if (c.geometry) c.geometry.dispose(); if (c.userData.own && c.material) c.material.dispose(); }
  },
  /** the rigs as you edit: each drawn as the rig it is, where it stands (lifted: where a drag has it) */
  syncRigs(lifted) {
    const want = new Map();
    if (this.on && !this.testing) for (const [id, v] of this.view) if (sdIsRig(v)) want.set(id, lifted && lifted.has(id) ? lifted.get(id) : v);
    for (const [id, r] of this.rigViews) if (!want.has(id)) { r.a.destroy(); this.rigViews.delete(id); }
    for (const [id, v] of want) {
      let r = this.rigViews.get(id);
      // (as it is in the game: its colours, its parts' own, its Motor6Ds)
      if (!r || r.k !== v.k || r.rm !== v.rm || r.c !== v.c) {
        const lk = rigLook(v) || {}, c = rigCols(v), key = JSON.stringify([c, lk]);
        if (!r) {
          const a = new Agent({ name: v.dn || v.n || SD_RIGS[v.rg].n, team: 'dummy', kind: 'dummy', unarmed: true });
          a.spawn({ x: v.x, y: v.y, z: v.z, yaw: v.yaw });
          this.rigViews.set(id, r = { a, key: '' });
        }
        if (r.key !== key) { r.key = key; r.a.colors = { skin: c[0], shirt: c[1], pants: c[2], limbs: lk.l || null, tr: lk.t || null, faceT: lk.f || 0 }; Assets.colorRig(r.a.rig, r.a.colors); Rigs.dress(r.a, lk); }
        r.k = v.k; r.rm = v.rm; r.c = v.c;
      }
      r.a.pos.set(v.x, v.y, v.z); r.a.yaw = r.a.bodyYaw = v.yaw;
      r.a.rig.root.position.copy(r.a.pos);
    }
  },
  dropRigs() { for (const r of this.rigViews.values()) r.a.destroy(); this.rigViews.clear(); },
  /** the starts, selection boxes (yours, the others' in their colours), what's lifted for a drag */
  drawOverlays() {
    this.clearOverlays();
    const g = this.overlay;
    if (!g) return;
    const drag = this.drag, lifted = drag && drag.lift;
    // starts: a disc in the side's colour, an arrow where it faces, a post
    for (const [id, v] of this.view) {
      if (!sdIsStart(v)) continue;
      const s = lifted && lifted.has(id) ? lifted.get(id) : v;
      g.add(this.startMesh(s));
    }
    // a drag: the parts lifted out of the map, drawn on their own as they go
    if (lifted) {
      const boxes = [...lifted.values()].filter(sdIsPart);
      if (boxes.length) for (const m of World.meshesFor(boxes, false)) g.add(m);
    }
    // selection boxes (a part at an angle: its own turned box)
    // (a part of a Rig's body too, as 'k3f0a1/Head': valOf)
    const val = id => (id.includes('/') ? this.limbOf(val(Welds.item(id)), id.slice(id.indexOf('/') + 1)) : lifted && lifted.has(id) ? lifted.get(id) : this.view.get(id));
    const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const vals = lifted ? new Map([...this.view, ...lifted]) : null;
    const boxLines = (ids, col, px, op) => {
      const pos = [];
      for (const id of ids) {
        const v = val(id);
        if (!v || sdIsSvc(v)) continue;
        // (a Model or a Folder: one box round all that's in it, as Roblox Studio's)
        let c;
        if (sdHasItems(v)) {
          // (a Model's turned as its pivot is, as Roblox's: its PrimaryPart, or as the Model's been turned; a Rig's as that faces, with what's in its hand)
          const q = sdIsRig(v) ? new THREE.Quaternion().setFromAxisAngle(SD_AX[1], v.yaw) : v.g === 'm' ? this.pivotTurn(id, vals) : new THREE.Quaternion(), bx = this.boxIn(this.leaves([id]), q, vals);
          if (!bx) continue;
          c = SD_CORNERS.map(([i, j, k]) => new THREE.Vector3(i * bx.half.x, j * bx.half.y, k * bx.half.z).applyQuaternion(q).add(bx.c).toArray());
        } else c = this.cornerList(v, 0);
        for (const [a, b] of EDGES) pos.push(...c[a], ...c[b]);
      }
      if (!pos.length) return;
      g.add(sdLines(pos, col, px, op));
    };
    for (const w of this.who.values()) boxLines(w.sel || [], w.c, 2);
    // (what the pointer's on, thinner and paler, as Roblox Studio's hover; then yours, thicker)
    if (this.hover && !this.sel.includes(this.hover) && val(this.hover)) boxLines([this.hover], '#9fe0ff', 2, 0.9);
    // (one of a Rig's body selected, or something in it: that part's lines, not all of the Rig's)
    const limbs = [...new Set(this.objList().map(o => [o.id, Inst.limb(val(o.id), o.path)]).filter(([, n]) => n).map(([id, n]) => id + '/' + n))];
    boxLines(this.objNow() && limbs.some(l => l.startsWith(this.obj.id + '/')) ? limbs : this.sel.concat(limbs), '#2fb6ff', 3.2);
    // (the PrimaryPart of a Model that's selected: its own lines, thin and yellow, a dot in its middle: the Model's pivot)
    for (const id of this.sel) {
      const pp = this.primaryOf(id);
      if (!pp) continue;
      boxLines([pp], '#ffd84a', 1.6, 0.9);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffd84a', depthTest: false, transparent: true })), v = val(pp);
      dot.userData.own = true; dot.position.set(v[0], v[1], v[2]); dot.renderOrder = 998;
      g.add(dot);
    }
    // (welds (their ask, 2026-12-22): a line from the one part's middle to the other's. The one selected, those of the parts
    // selected; Show Welds: all of them)
    const wsel = new Set(this.objList().map(o => o.id + '/' + o.path.join('/'))), its = new Set(this.obj ? limbs : this.leaves()), J = Welds.all(this.view);
    // (a Rig's own Motor6D that's selected: the two it holds)
    for (const o of this.objList()) { const s = Inst.std(this.view.get(o.id), o.path); if (s && s.c === 'Motor6D') { const k = instFull(Inst.find(this.view.get(o.id), o.path).kid); J.push({ id: o.id, path: o.path, k: Object.assign(k, { p0: this.refFull(o.id, k.p0), p1: this.refFull(o.id, k.p1) }) }); } }
    for (const { id, path, k } of J) {
      const a = k.p0 && val(k.p0), b = k.p1 && val(k.p1), on = wsel.has(id + '/' + path.join('/'));
      if (!sdIsPart(a) || !sdIsPart(b) || !(on || this.showWelds || [k.p0, k.p1].some(p => its.has(p) || its.has(Welds.item(p))))) continue;
      if (on) boxLines([k.p0, k.p1], '#c9a6ff', 1.6, 0.9);
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 1e-6) g.add(sdLines([a[0], a[1], a[2], b[0], b[1], b[2]], k.on ? '#c9a6ff' : '#7d7690', on ? 5 : 3, on ? 1 : 0.85));
      for (const v of [a, b]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(on ? 0.12 : 0.08, 12, 8), new THREE.MeshBasicMaterial({ color: k.on ? '#c9a6ff' : '#7d7690', depthTest: false, transparent: true }));
        dot.userData.own = true; dot.position.set(v[0], v[1], v[2]); dot.renderOrder = 998;
        g.add(dot);
      }
    }
    // (each Camera: what it sees, as lines out from it to a 16:9 frame, yellow for the ThumbnailCamera, else blue; the selected
    // one brighter)
    for (const [id, v] of this.view) {
      if (!isCam(v)) continue;
      const tc = isThumbCam(v), sl = this.sel.includes(id);
      const q = sdQuat(v, new THREE.Quaternion()), c = new THREE.Vector3(v[0], v[1], v[2]), L = 2.2, f = (sdProps(v).fov || 70) * Math.PI / 360;
      const hy = Math.tan(f) * L, hx = hy * 16 / 9, P = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => new THREE.Vector3(x, y, -L).applyQuaternion(q).add(c));
      const pts = [];
      for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; pts.push(c.x, c.y, c.z, a.x, a.y, a.z, a.x, a.y, a.z, b.x, b.y, b.z); }
      const up = new THREE.Vector3(0, hy * 1.35, -L).applyQuaternion(q).add(c), u0 = new THREE.Vector3(-hx * 0.3, hy * 1.05, -L).applyQuaternion(q).add(c), u1 = new THREE.Vector3(hx * 0.3, hy * 1.05, -L).applyQuaternion(q).add(c);
      pts.push(u0.x, u0.y, u0.z, up.x, up.y, up.z, up.x, up.y, up.z, u1.x, u1.y, u1.z);         // (its top: a little roof over the frame)
      g.add(sdLines(pts, tc ? (sl ? '#ffe066' : '#c9a43a') : sl ? '#8fd0ff' : '#4f86ad', sl ? 2.5 : 1.5, sl ? 1 : 0.7));
    }
    // (Attachments (their ask, 2026-12-21): the selected part's, Model's, Rig's or the Workspace's as small green balls, through it; the
    // one selected bigger, its Axis (its X) yellow and its SecondaryAxis (its Y) orange, as Roblox Studio's)
    const atSel = this.attSel();
    for (const id of this.sel) {
      const v = val(id), b0 = Inst.kids(v).length ? this.itemAt(id, vals) : null;
      if (!b0) continue;
      const walk = (list, path, c, q) => {
        for (const k of list || []) {
          if (k.c !== 'Attachment') { if (k.k && (INST_SCRIPTS.includes(k.c) || k.c === 'Configuration')) walk(k.k, path.concat(k.i), c, q); continue; }
          const p = path.concat(k.i), on = atSel && atSel.id === id && atSel.path.join('/') === p.join('/');
          const w = instAttPos(k, c, q, new THREE.Vector3()), qa = q.clone().multiply(instQuat(k.ori));
          const ball = new THREE.Mesh(new THREE.SphereGeometry(on ? 0.13 : 0.09, 14, 10), new THREE.MeshBasicMaterial({ color: on ? '#7dffae' : '#3fcf6a', depthTest: false, transparent: true }));
          ball.userData.own = true; ball.position.copy(w); ball.renderOrder = 998;
          g.add(ball);
          if (on) {
            for (const [ax, col] of [[0, '#ffd84a'], [1, '#ff9a2e']]) {
              const d = SD_AX[ax].clone().applyQuaternion(qa), e = w.clone().addScaledVector(d, 0.55);
              g.add(sdLines([w.x, w.y, w.z, e.x, e.y, e.z], col, 3, 1));
              const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 10), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }));
              tip.userData.own = true; tip.renderOrder = 998; tip.position.copy(e);
              tip.quaternion.setFromUnitVectors(SD_AX[1], d);
              g.add(tip);
            }
          }
          walk(k.k, p, w, qa);
        }
      };
      if (!sdIsRig(v)) { walk(Inst.kids(v), [], b0.p, b0.q); continue; }
      // (a Rig's: its body has 49 of its own: those of the part that's selected, else only those that were put in)
      walk(Inst.kids(v).filter(k => !RIG_OWN.has(k.i)), [], b0.p, b0.q);
      for (const q of Inst.kids(v)) {
        const s = RIG_OWN.get(q.i);
        if (!s || s.c !== 'Part' || !q.k) continue;
        walk(limbs.includes(id + '/' + q.i) ? q.k : q.k.filter(k => k.vis || !s.k.some(x => x.i === k.i)), [q.i], new THREE.Vector3(...q.pos), instQuat(q.ori));
      }
    }
    // Show Orientation (the Explorer's): its Front (-Z, Roblox's LookVector) a blue disc with an F on it, its Up a green cone
    for (const id of this.showOri) {
      const v = val(id);
      if (!sdIsPart(v)) continue;
      const q = sdQuat(v, new THREE.Quaternion()), c = new THREE.Vector3(v[0], v[1], v[2]);
      const r = clamp(Math.min(v[3], v[4]) * 0.36, 0.12, 1.4);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ map: sdFrontTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      disc.userData.own = true;
      disc.position.set(0, 0, -v[5] / 2 - 0.015).applyQuaternion(q).add(c);
      disc.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(SD_AX[1], Math.PI));
      disc.renderOrder = 997;
      g.add(disc);
      const h = clamp(Math.min(v[3], v[5]) * 0.5, 0.25, 1.6);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(h * 0.42, h, 3), new THREE.MeshBasicMaterial({ color: '#36d35d' }));
      cone.userData.own = true;
      cone.position.set(0, v[4] / 2 + h / 2 + 0.02, 0).applyQuaternion(q).add(c);
      cone.quaternion.copy(q);
      g.add(cone);
    }
    this.syncRigs(lifted);
  },
  startMesh(s) {
    const col = (SD_SIDES[s.sp] || SD_SIDES.f).c, grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), mat); disc.position.y = 0.05; grp.add(disc);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 })); post.position.y = 1.3; grp.add(post);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 12), mat);
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.25, -0.85); grp.add(arrow);
    grp.position.set(s.x, s.y, s.z); grp.rotation.y = s.yaw;
    return grp;
  },
  /** a part's or a start's box round it, along the world's axes: [lo, hi] (pad: a little bigger). A part at an angle: the box
      its turned corners fit in */
  bounds(v, pad) {
    const p = pad || 0;
    if (sdIsPart(v)) {
      const m = partRot(sdOri(v)), hx = v[3] / 2, hy = v[4] / 2, hz = v[5] / 2;
      const ex = m ? Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz : hx;
      const ey = m ? Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz : hy;
      const ez = m ? Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz : hz;
      return [new THREE.Vector3(v[0] - ex - p, v[1] - ey - p, v[2] - ez - p), new THREE.Vector3(v[0] + ex + p, v[1] + ey + p, v[2] + ez + p)];
    }
    if (sdIsRig(v)) { const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), q = new THREE.Vector3(); for (const c of this.cornerList(v, p)) { q.fromArray(c); lo.min(q); hi.max(q); } return [lo, hi]; }
    return [new THREE.Vector3(v.x - 0.9 - p, v.y - p, v.z - 0.9 - p), new THREE.Vector3(v.x + 0.9 + p, v.y + 2.6 + p, v.z + 0.9 + p)];
  },
  /** its eight corners ([x, y, z] each, SD_CORNERS' order) in the world: a part's own turned box (pad: a little bigger) */
  cornerList(v, pad) {
    const p = pad || 0;
    // (a Rig: round all of its body, the way it faces)
    if (sdIsRig(v)) { const [lo, hi] = this.rigBox(v), c = Math.cos(v.yaw), s = Math.sin(v.yaw); return SD_CORNERS.map(([i, j, k]) => { const x = i < 0 ? lo[0] - p : hi[0] + p, z = k < 0 ? lo[2] - p : hi[2] + p; return [v.x + c * x + s * z, v.y + (j < 0 ? lo[1] - p : hi[1] + p), v.z - s * x + c * z]; }); }
    if (sdIsPart(v) && sdOri(v)) {
      const m = partRot(sdOri(v)), hx = v[3] / 2 + p, hy = v[4] / 2 + p, hz = v[5] / 2 + p;
      return SD_CORNERS.map(([i, j, k]) => {
        const x = i * hx, y = j * hy, z = k * hz;
        return [v[0] + m[0] * x + m[1] * y + m[2] * z, v[1] + m[3] * x + m[4] * y + m[5] * z, v[2] + m[6] * x + m[7] * y + m[8] * z];
      });
    }
    const [lo, hi] = this.bounds(v, p);
    return SD_CORNERS.map(([i, j, k]) => [i < 0 ? lo.x : hi.x, j < 0 ? lo.y : hi.y, k < 0 ? lo.z : hi.z]);
  },
  /** the box round Rig v's body, from its feet, the way it faces: [lo, hi] */
  rigBox(v) {
    let b = this.rigBoxes.get(v);
    if (b) return b;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    for (const k of Inst.kids(v)) {
      if (k.c !== 'Part') continue;
      for (const [X, Y, Z] of this.cornerList(this.limbOf(v, k.i))) [c * (X - v.x) - s * (Z - v.z), Y - v.y, s * (X - v.x) + c * (Z - v.z)].forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); });
    }
    this.rigBoxes.set(v, b = [lo, hi]);
    return b;
  },
  rigBoxes: new WeakMap(),
  /** the box round a set of ids: { lo, hi, c (its middle) } */
  boxOf(ids, vals) {
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    // (a Model or a Folder: what's in it)
    if (!vals && ids.some(id => sdIsGroup(this.view.get(id)))) ids = this.leaves(ids);
    for (const id of ids) {
      const v = vals ? vals.get(id) : this.view.get(id);
      if (!v || sdIsGroup(v) || sdIsSvc(v)) continue;
      const [a, b] = this.bounds(v);
      lo.min(a); hi.max(b);
    }
    if (lo.x === Infinity) return null;
    return { lo, hi, c: lo.clone().add(hi).multiplyScalar(0.5) };
  },
  /** the box round a set of ids along a frame's axes (q: its rotation): { c (its middle, in the world), half (its half sizes) } */
  boxIn(ids, q, vals) {
    const qi = q.clone().invert(), lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), p = new THREE.Vector3();
    for (const id of ids) {
      const v = this.valOf(id, vals);
      if (!v || sdIsGroup(v) || sdIsSvc(v)) continue;
      for (const c of this.cornerList(v)) { p.set(c[0], c[1], c[2]).applyQuaternion(qi); lo.min(p); hi.max(p); }
    }
    if (lo.x === Infinity) return null;
    return { c: lo.clone().add(hi).multiplyScalar(0.5).applyQuaternion(q), half: hi.clone().sub(lo).multiplyScalar(0.5) };
  },
  // ---------------------------------------------------------------- a Rig's body (their ask, 2026-12-23: "make the Rigs the same way as
  // roblox studio like Motor6D and character as a model": instances.js RIG_BODY, rigList). One of its parts is said as 'k3f0a1/RightHand', the
  // Rig's id and its name; in that Rig itself (a weld in its hand), by its name alone
  /** part n of Rig v's body, as a part of the map's is kept: where it is, how big, how it's turned. null: it hasn't it (any more) */
  limbOf(v, n) { const q = sdIsRig(v) ? Inst.kids(v).find(k => k.i === n && k.c === 'Part') : null; return q ? [...q.pos, ...q.sz, q.col, 'smooth', false, 0, n, q.ori.some(x => x) ? q.ori : 0] : null; },
  /** item id's value (vals: as a drag has them), or one of a Rig's parts ('k3f0a1/Head'), as a part's */
  valOf(id, vals) { const i = id.indexOf('/'), v = (vals || this.view).get(i < 0 ? id : id.slice(0, i)); return i < 0 ? v : this.limbOf(v, id.slice(i + 1)); },
  /** what a reference r that's kept in item id is, said in full; and back, as it's kept in item id */
  refFull(id, r) { return r && RIG_ROLE[r] !== undefined && sdIsRig(this.view.get(id)) ? id + '/' + r : r; },
  refKept(id, r) { return r && sdIsRig(this.view.get(id)) && r.startsWith(id + '/') ? r.slice(id.length + 1) : r; },
  /** objects (copies: changed) on their way from item a (null: the clipboard) to item b (null: that, or the Workspace): what they go by, said so there */
  refsTo(list, a, b) {
    if (a === b || !(sdIsRig(this.view.get(a)) || sdIsRig(this.view.get(b)))) return list;
    const walk = l => { for (const o of l || []) { for (const [k, ty] of (INST_SCHEMA[o.c] || { p: [] }).p) if (ty === 'ref' && o[k]) o[k] = this.refKept(b, this.refFull(a, o[k])); walk(o.k); } };
    walk(list);
    return list;
  },
  /** can the object o never leave its Rig: its HumanoidRootPart, its Humanoid (what the game stands it up by) */
  stays(o) { const s = o.path.length === 1 && Inst.std(this.view.get(o.id), o.path); return !!s && (s.i === 'HumanoidRootPart' || s.i === 'Humanoid'); },
  /** the part of a Rig's body that's selected, it alone ('k3f0a1/Head'): the handles are on it, and move all of the Rig, as Roblox Studio's. null: none is */
  limbSel() { const ob = this.objNow(); return ob && !(this.objs || []).length && this.obj.path.length === 1 && Inst.limb(ob.v, this.obj.path) ? this.obj.id + '/' + this.obj.path[0] : null; },
  /** the nearest part of Rig v's body the ray hits: [its name, how far]; null: it's past them all */
  limbHit(v, ray) {
    const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion();
    let best = null;
    for (const k of Inst.kids(v)) {
      const L = k.c === 'Part' && RIG_ROLE[k.i] >= 0 ? this.limbOf(v, k.i) : null;          // (not its HumanoidRootPart: it isn't seen)
      if (!L) continue;
      sdQuat(L, q).invert();
      o.copy(ray.origin); o.x -= L[0]; o.y -= L[1]; o.z -= L[2];
      const t = sdHitLocal(L, o.applyQuaternion(q), d.copy(ray.direction).applyQuaternion(q));
      if (t >= 0 && (!best || t < best[1])) best = [k.i, t];
    }
    return best;
  },
  /** what's in the Rigs these changes move goes with them, as in any Model: more changes (Properties: a drag has them all already) */
  carried(ch) {
    const out = [], had = new Set(ch.map(([id]) => id));
    let C = null;
    for (const [id, n] of ch) {
      const v = this.view.get(id);
      if (!sdIsRig(n) || !sdIsRig(v) || (n.x === v.x && n.y === v.y && n.z === v.z && n.yaw === v.yaw)) continue;
      C = C || this.childMap();
      const its = this.under(C.get(id) || [], false, C).filter(c => !had.has(c)), d = [n.x - v.x, n.y - v.y, n.z - v.z];
      for (const [c, w] of its.length ? this.turned(new Map(its.map(c => [c, this.view.get(c)])), SD_AX[1], n.yaw - v.yaw, new THREE.Vector3(v.x, v.y, v.z)) : []) {
        if (sdIsPart(w)) d.forEach((x, i) => { w[i] = sdR(w[i] + x); }); else ['x', 'y', 'z'].forEach((k, i) => { w[k] = sdR(w[k] + d[i]); });
        out.push([c, w]); had.add(c);
      }
    }
    return out;
  },
  /** the way the handles point: the world's, or the first selected part's own (Local, Ctrl+L, as Roblox Studio's). Scale's are
      always the part's own: its handles sit on its own faces, as Roblox's do */
  frame(q) {
    q = q || new THREE.Quaternion();
    // (several parts: the world's, the box round them all, as Roblox Studio scales a group; one Model: its own box's sides, turned
    // as its pivot is)
    const v0 = this.sel.length === 1 ? this.view.get(this.sel[0]) : null, one = sdIsPart(v0) || !!v0 && v0.g === 'm';
    if ((this.tool === 'scale' && one) || this.local) {
      const m = this.sel[0], g = this.view.get(m), lim = this.limbSel();
      if (g && g.g === 'm') return q.copy(this.pivotTurn(m));
      if (lim) return sdQuat(this.valOf(lim), q);
      if (this.sel.length === 1 && sdIsRig(g)) return q.setFromAxisAngle(SD_AX[1], g.yaw);
      for (const id of this.leaves()) { const v = this.view.get(id); if (sdIsPart(v)) return sdQuat(v, q); }
    }
    return q.identity();
  },
  /** does Scale work on what's selected as a group (evenly every way, Roblox Studio's): a Model, a Folder, or more than one */
  groupScale() { return this.sel.length > 1 || this.sel.some(id => sdIsGroup(this.view.get(id))); },

  // ---------------------------------------------------------------- the others (Team Create)
  addWho(w) {
    const o = { id: w.id, name: String(w.name || 'Someone'), c: w.c || '#ffffff', colors: w.colors, cam: w.cam || null, sel: w.sel || [], at: null };
    // their camera: a small body in their colour with a lens, their name over it (the tag layer: studioui.js)
    const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: o.c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.62, 1.0), mat); grp.add(body);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.42, 14), new THREE.MeshBasicMaterial({ color: '#1b1f27' }));
    lens.rotation.x = Math.PI / 2; lens.position.z = -0.68; grp.add(lens);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), mat); top.position.y = 0.4; grp.add(top);
    grp.visible = false;
    World.scene.add(grp);
    o.mesh = grp;
    o.tag = StudioUI.makeTag(o);
    this.who.set(o.id, o);
    return o;
  },
  dropWho(w) {
    if (w.mesh) { World.scene.remove(w.mesh); w.mesh.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
    if (w.tag) w.tag.remove();
  },
  onWho(m) {
    if (!this.on) return;
    if (m.add && m.add.id !== Net.id) {
      const old = this.who.get(m.add.id);
      if (old) this.dropWho(old);
      const w = this.addWho(m.add);
      Chat.system(`${w.name} joined the edit.`);
      StudioUI.toastWho(w, 'joined');
      Sfx.play('go', 0.4);
    }
    if (m.del) {
      const w = this.who.get(m.del);
      if (w) { this.dropWho(w); this.who.delete(m.del); Chat.system(`${w.name} left the edit.`); }
      this.dirty = true;
    }
    StudioUI.renderWho();
  },
  /** go to where someone's camera is (a click on them in the Team list) */
  goTo(id) {
    const w = this.who.get(id);
    if (!w || !w.cam) return;
    const [x, y, z, yaw, pitch] = w.cam;
    Object.assign(this.cam, { x: x + Math.sin(yaw) * 3, y: y + 1, z: z + Math.cos(yaw) * 3, yaw, pitch });
  },

  // ---------------------------------------------------------------- each frame
  update(dt) {
    if (this.testing) { this.updateTest(dt); return; }
    SdCode.tick(); SdCmd.tick(dt);
    this.fly(dt);
    const c = this.cam;
    // where your camera is, for the others (a few times a second, when it moved)
    this.camT -= dt;
    if (this.camT <= 0) {
      const msg = [sdR(c.x), sdR(c.y), sdR(c.z), sdR(c.yaw), sdR(c.pitch)], s = msg.join();
      if (s !== this.camSent) { this.camSent = s; Net.send({ t: 'sd_cam', c: msg }); }
      this.camT = 0.1;
    }
    // the others' cameras, eased toward where they were last
    for (const w of this.who.values()) {
      if (!w.cam) { w.mesh.visible = false; continue; }
      const [x, y, z, yaw, pitch] = w.cam;
      if (!w.at) w.at = { x, y, z, yaw, pitch };
      const a = w.at, k = 1 - Math.exp(-12 * dt);
      a.x += (x - a.x) * k; a.y += (y - a.y) * k; a.z += (z - a.z) * k;
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * k; a.pitch += (pitch - a.pitch) * k;
      // (right where yours is, as when you both open a map: not drawn, or its lens fills your screen. The name tag goes with it)
      w.mesh.visible = Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) > 2.5;
      w.mesh.position.set(a.x, a.y, a.z);
      w.mesh.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    }
    StudioUI.placeTags();
    // the map again when it changed (not more than ten times a second); just the lines when only they did (a click, a hover)
    this.buildT -= dt;
    if (this.dirty && this.buildT <= 0) { this.rebuild(); this.buildT = 0.1; this.ovDirty = false; }
    else if (this.ovDirty) { this.ovDirty = false; this.drawOverlays(); }
    const rb = World.renderer && World.renderer.getDrawingBufferSize(this._rb || (this._rb = new THREE.Vector2()));
    if (rb) SD_LINE_U.res.value.copy(rb);
    for (const r of this.rigViews.values()) { r.a.wish && r.a.wish.set(0, 0, 0); r.a.animate(dt, true); }
    if (this.rigViews.size) Inst.ride();          // (what's in their bodies, on them: a light in a hand)
    this.placeGizmo();
    SdObj.draw();
  },
  /** the editor's camera moved by the mouse, the keys, a finger, and the 3D view seen from it (in a test too, on the server's game:
      studiolive.js) */
  fly(dt) {
    const c = this.cam, typing = Chat.isTyping() || StudioUI.typing();
    // the camera: look with the right button held (Input locks the pointer for it, as the lobby's), fly with the keys
    if (Input.locked) {
      const k = Settings.data.sens * ROBLOX_MOUSE_DELTA * ROBLOX_RAD_PER_PX;
      c.yaw -= Input.mouse.dx * k;
      c.pitch = clamp(c.pitch - Input.mouse.dy * k * 0.77, -1.55, 1.55);
    }
    const f = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    const r = new THREE.Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    const K = this.keys, slow = K.has('ShiftLeft') || K.has('ShiftRight'), mv = new THREE.Vector3();
    if (!typing && !['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight'].some(k => K.has(k))) {          // (a shortcut: Ctrl+D, Alt+A...)
      if (K.has('KeyW')) mv.add(f); if (K.has('KeyS')) mv.sub(f);
      if (K.has('KeyD')) mv.add(r); if (K.has('KeyA')) mv.sub(r);
      if (K.has('KeyE')) mv.y += 1; if (K.has('KeyQ')) mv.y -= 1;
    }
    // (touch: the joystick as W A S D, the Up / Down buttons as E / Q)
    const S = this.stickV;
    if (S.x || S.y) mv.addScaledVector(f, S.y).addScaledVector(r, S.x);
    mv.y += this.tUpDown;
    const sp = 26 * this.speed * (slow ? 0.3 : 1) * dt;
    c.x += mv.x * sp; c.y += mv.y * sp; c.z += mv.z * sp;
    if (Input.mouse.wheel) this.zoom(-Input.mouse.wheel * 3.2 * this.speed);
    // (Roblox Studio's keys: , and . turn the camera, Page Up and Page Down tip it)
    if (!typing) {
      c.yaw += ((K.has('Comma') ? 1 : 0) - (K.has('Period') ? 1 : 0)) * 1.9 * dt;
      c.pitch = clamp(c.pitch + ((K.has('PageUp') ? 1 : 0) - (K.has('PageDown') ? 1 : 0)) * 1.3 * dt, -1.55, 1.55);
    }
    const cam = World.camera;
    // (looked through a Camera (tcamLook): its FieldOfView till you move or turn)
    if (this.fovWas && (mv.lengthSq() > 0 || Input.mouse.wheel || (Input.locked && (Input.mouse.dx || Input.mouse.dy)))) { cam.fov = this.fovWas; this.fovWas = 0; cam.updateProjectionMatrix(); }
    cam.position.set(c.x, c.y, c.z);
    cam.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
  },

  // ---------------------------------------------------------------- picking
  /** the pointer's ray (client x, y) */
  rayAt(x, y) {
    const ndc = new THREE.Vector2((x - View.x) / View.w * 2 - 1, -((y - View.y) / View.h) * 2 + 1);
    this._ray.setFromCamera(ndc, World.camera);
    return this._ray.ray;
  },
  /** the nearest part or start under the pointer: its id, or null. A part is hit as its shape is (a ball round, a wedge's
      slope, at any angle: in its own frame); a Locked one isn't (Roblox's Locked: the Explorer still selects it). fine: of a Rig, the part
      of its body that's there ('k3f0a1/Head') */
  pick(x, y, fine) {
    const ray = this.rayAt(x, y), box = new THREE.Box3(), hit = new THREE.Vector3(), qi = new THREE.Quaternion(), c = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const [id, v] of this.view) {
      let t, inside;
      if (sdIsGroup(v) || sdIsSvc(v)) continue;
      if (sdIsPart(v)) {
        if (sdProps(v).l) continue;
        sdQuat(v, qi).invert();
        o.copy(ray.origin).sub(c.set(v[0], v[1], v[2])).applyQuaternion(qi);
        d.copy(ray.direction).applyQuaternion(qi);
        t = sdHitLocal(v, o, d);
        if (t < 0) continue;
        inside = t === 0;
      } else if (sdIsRig(v)) {
        const h = this.limbHit(v, ray);
        if (h && h[1] < bd) { bd = h[1]; best = fine ? id + '/' + h[0] : id; }
        continue;
      } else {
        const [lo, hi] = this.bounds(v);
        box.set(lo, hi);
        if (!ray.intersectBox(box, hit)) continue;
        t = hit.distanceTo(ray.origin);
        inside = box.containsPoint(ray.origin);
      }
      // (inside a big part, a floor you stand over: what's in it still comes first)
      const score = inside ? 1e4 : t;
      if (score < bd) { bd = score; best = id; }
    }
    return best;
  },
  // ---------------------------------------------------------------- Models and Folders: the tree
  /** what's in what: parent id ('' the Workspace) -> its ids, in the map's order (one in something that's gone: the Workspace's) */
  childMap() {
    const m = new Map([['', []]]);
    for (const [id, v] of this.view) {
      let p = sdParent(v);
      if (p && (p === id || !sdHasItems(this.view.get(p)))) p = null;
      const k = p || '';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(id);
    }
    // (a loop of groups each in the other, from two people's changes crossing: the ones in it shown in the Workspace)
    const seen = new Set(), reach = id => { if (seen.has(id)) return; seen.add(id); for (const c of m.get(id) || []) reach(c); };
    reach('');
    for (const [id, v] of this.view) if (!seen.has(id) && sdHasItems(v)) { m.get('').push(id); const p = sdParent(v); if (m.has(p)) m.set(p, m.get(p).filter(x => x !== id)); reach(id); }
    return m;
  },
  /** every id in these (a Model's, a Folder's, a Rig's: all that's in it, however deep), the groups too (with: false: only parts,
      Rigs and starts) */
  under(ids, withGroups, cm) {
    const C = cm || this.childMap(), out = [], seen = new Set();
    const go = id => {
      if (seen.has(id) || !this.view.has(id)) return;
      seen.add(id);
      const v = this.view.get(id);
      if (sdIsGroup(v)) { if (withGroups) out.push(id); for (const c of C.get(id) || []) go(c); }
      else if (!sdIsSvc(v)) { out.push(id); if (sdIsRig(v)) for (const c of C.get(id) || []) go(c); }      // (the StarterGui: a service, not moved, copied or deleted)
    };
    for (const id of ids) go(id);
    return out;
  },
  /** the parts and starts what's selected stands for (a Model, a Folder: what's in it) */
  leaves(ids) { return this.under(ids || this.sel, false); },
  /** of what's selected, those not inside another one that's selected (what Group, Copy, Delete take as they are) */
  roots(ids) {
    const s = new Set(ids || this.sel);
    return (ids || this.sel).filter(id => !sdIsSvc(this.view.get(id))).filter(id => { for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) if (s.has(p)) return false; return true; });
  },
  /** what a click on a part in the 3D view selects: the outermost Model it's in (Roblox's; a Rig is one), or itself */
  topOf(id) {
    let top = id;
    for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) { const g = this.view.get(p); if (!sdHasItems(g)) break; if (g.g !== 'f') top = p; }
    return top;
  },
  /** is a inside b (however deep)? */
  isIn(a, b) { for (let p = sdParent(this.view.get(a)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) if (p === b) return true; return false; },
  /** the Models among these and in them, however deep (a turn, a scale goes for each: its Orientation, its Scale) */
  modelsIn(ids) { return this.under(ids || this.sel, true).filter(id => this.view.get(id).g === 'm'); },
  /** the Model a part's in (the nearest), or null (a Rig's PrimaryPart is its HumanoidRootPart, always) */
  modelOf(id) { for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) { const g = this.view.get(p); if (sdIsRig(g)) return null; if (g && g.g === 'm') return p; } return null; },
  /** a Model's PrimaryPart (their ask, 2026-12-22: "the model should have PrimaryPart like roblox studio"): the id of the part
      in it (its pp) that says where the Model is and which way it's turned; null if none's picked, or the one that was is gone
      or isn't in it any more (Roblox's goes back to nil) */
  primaryOf(id) { const g = this.view.get(id); return g && g.g === 'm' && g.pp && sdIsPart(this.view.get(g.pp)) && this.isIn(g.pp, id) ? g.pp : null; },
  /** which way a Model's pivot is turned (Roblox's GetPivot): as its PrimaryPart is; with none, as the Model's been turned (its
      o). vals: the parts as a drag has them (and the turn it's giving the Model with them) */
  pivotTurn(id, vals) {
    const g = this.view.get(id), pp = this.primaryOf(id), D = this.drag;
    if (pp) return sdQuat(vals && vals.get(pp) || this.view.get(pp), new THREE.Quaternion());
    const q = g && g.o ? instQuat(g.o) : new THREE.Quaternion();
    if (vals && D && D.models && D.models.includes(id)) {
      if (D.h.h === 'rotate' && D.ang) q.premultiply(new THREE.Quaternion().setFromAxisAngle(D.A, D.ang)); else if (D.qr) q.premultiply(D.qr);
    }
    return q;
  },
  /** a Model's pivot, what it's moved, turned and scaled round: { p (where it is), q (pivotTurn), part (its PrimaryPart's id, or
      null) }: its PrimaryPart's middle; with none, the middle of the box round what's in it. null: nothing's in it */
  pivotOf(id, vals) {
    const q = this.pivotTurn(id, vals), pp = this.primaryOf(id), v = pp && (vals && vals.get(pp) || this.view.get(pp));
    if (v) return { p: new THREE.Vector3(v[0], v[1], v[2]), q, part: pp };
    const bx = this.boxIn(this.leaves([id]), q, vals);
    return bx ? { p: bx.c, q, part: null } : null;
  },
  /** where the Rotate handles turn what's selected round: one Model, its pivot (a Rig's: its HumanoidRootPart); else c, the middle of the box round it all */
  turnAt(c) {
    const v = this.sel.length === 1 ? this.view.get(this.sel[0]) : null, pv = v && v.g === 'm' ? this.pivotOf(this.sel[0]) : null;
    return pv ? pv.p : sdIsRig(v) && !this.limbSel() ? this.itemAt(this.sel[0]).p : c;
  },
  setPrimary(id, pp) {
    const g = this.view.get(id);
    if (!g || g.g !== 'm' || (g.pp || null) === (pp || null)) return;
    const n = Object.assign({}, g);
    if (pp) n.pp = pp; else delete n.pp;
    this.put([[id, n]]);
    StudioUI.out(pp ? `${sduNameOf(this.view.get(pp))} is ${g.n}'s PrimaryPart.` : `${g.n} has no PrimaryPart now.`);
    Sfx.play('equip', 0.45);
  },
  /** the changes for Models whose PrimaryPart leaves them as these ids go in pid (null: the Workspace): they have none then */
  freed(ids, pid) {
    const to = new Set(), its = new Set(this.under(ids, true)), ch = [];
    for (let p = pid, n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) to.add(p);
    for (const [id, g] of this.view) if (sdIsGroup(g) && g.pp && its.has(g.pp) && !its.has(id) && !to.has(id)) { const n = Object.assign({}, g); delete n.pp; ch.push([id, n]); }
    return ch;
  },
  /** Ctrl+G (a Model) / Ctrl+Alt+G (a Folder): what's selected, in a new one where the first of them was */
  group(kind) {
    const r = this.roots();
    if (!r.length) { UI.toast('Select something to group first.'); Sfx.play('empty', 0.5); return; }
    const par = sdParent(this.view.get(r[0])), pid = par && sdHasItems(this.view.get(par)) ? par : null, gid = sdNewId();
    this.put([[gid, Object.assign({ g: kind, n: SD_GROUPS[kind].n }, pid ? { p: pid } : {})], ...r.map(id => [id, sdWithParent(this.view.get(id), gid)]), ...this.freed(r, pid)]);
    this.select([gid]);
    StudioUI.out(`Grouped ${r.length} into a ${SD_GROUPS[kind].n}.`);
    Sfx.play('equip', 0.45);
  },
  /** Ctrl+U: the Models and Folders selected taken apart, what was in them left where they were */
  ungroup() {
    const gs = this.sel.filter(id => sdIsGroup(this.view.get(id)));
    if (!gs.length) { UI.toast('Select a Model or a Folder to ungroup.'); Sfx.play('empty', 0.5); return; }
    const C = this.childMap(), ch = [], freed = [];
    for (const g of gs) {
      const up = sdParent(this.view.get(g));
      for (const c of C.get(g) || []) { if (gs.includes(c)) continue; ch.push([c, sdWithParent(this.view.get(c), up && !gs.includes(up) ? up : null)]); freed.push(c); }
      ch.push([g, null]);
    }
    this.put(ch);
    this.select(freed);
    StudioUI.out(`Ungrouped ${gs.length}.`);
    Sfx.play('click', 0.45);
  },
  /** the Explorer's drag: ids into a Model, a Folder or a Rig (pid; null: the Workspace) */
  reparent(ids, pid) {
    if (pid && !sdHasItems(this.view.get(pid))) return;
    const ch = this.roots(ids).filter(id => id !== pid && !(pid && this.isIn(pid, id)) && sdParent(this.view.get(id)) !== pid)
      .map(id => [id, sdWithParent(this.view.get(id), pid)]);
    if (!ch.length) return;
    this.put(ch.concat(this.freed(ch.map(([id]) => id), pid)));
    if (pid) StudioUI.openTo(pid);
    Sfx.play('click', 0.4);
  },
  /** a new Model or Folder (in pid, or the Workspace), selected */
  insertGroup(kind, pid) {
    const id = sdNewId();
    this.put([[id, Object.assign({ g: kind, n: SD_GROUPS[kind].n }, pid ? { p: pid } : {})]]);
    if (pid) StudioUI.openTo(pid);
    this.select([id]);
    Sfx.play('equip', 0.45);
  },

  /** select ids (add: Shift / Ctrl, each added or taken off). obj: an object in one of them ({ id, path }) selected in the
      same go, so the Explorer and Properties are drawn once, with it (they were drawn with its part first) */
  select(ids, add, obj) {
    if (this.want) this.wantPart(null);
    // (add: the objects selected stay too: a part added to a Decal that's selected, both are)
    const was = add ? { ids: this.objNow() ? [] : this.sel, objs: this.objList() } : null;
    this.obj = obj ? { id: obj.id, path: obj.path.slice() } : null;
    this.objs = [];             // (more objects selected with it: selectObjs)
    const list = ids.filter(id => this.view.has(id));
    if (obj) StudioUI.reveal(obj.id, obj.path); else if (list.length) StudioUI.reveal(list[0]);          // (the Explorer opens what it's in, as Roblox Studio's)
    if (was) {
      const s = new Set(was.ids);
      for (const id of list) { if (s.has(id)) s.delete(id); else s.add(id); }
      this.sel = [...s];
      if (this.sel.length) this.objs = was.objs;
      else if (was.objs.length) { this.obj = was.objs[0]; this.objs = was.objs.slice(1); this.sel = [this.obj.id]; }
    } else this.sel = list;
    Net.send({ t: 'sd_sel', s: this.sel.slice(0, 500) });
    this.ovDirty = true;
    StudioUI.render(true);
  },
  /** what the pointer's on (the 3D view, the Explorer): its lines drawn paler */
  setHover(id) { if (id === this.hover) return; this.hover = id || null; this.ovDirty = true; },
  /** what's wholly inside a box on the screen (client pixels): a box round a few parts doesn't take the floor they stand on,
      or the walls round them */
  boxSelect(xa, ya, xb, yb, add, alt) {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb), v = this._v, out = [];
    const fit = new Set();
    for (const [id, val] of this.view) {
      if (sdIsGroup(val) || sdIsSvc(val) || sdProps(val).l) continue;           // (Locked: not from the 3D view)
      let inside = true;
      for (const c of this.cornerList(val)) {
        v.set(c[0], c[1], c[2]).project(World.camera);
        const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
        inside = v.z < 1 && sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
        if (!inside) break;
      }
      if (inside) fit.add(id);
    }
    // (a part in a Model: the Model, if all of it is in the box; Alt: the parts themselves)
    for (const id of fit) {
      const t = alt ? id : this.topOf(id);
      if (t === id) { if (!out.includes(id)) out.push(id); }          // (a Rig: in there with a part that's in it)
      else if (!out.includes(t) && this.leaves([t]).every(c => fit.has(c) || sdProps(this.view.get(c)).l)) out.push(t);
    }
    this.select(out, add);
  },
  setTool(t) { this.tool = t; StudioUI.renderTools(); },
  /** Ctrl+L: the handles along the world's axes or the part's own (Roblox Studio's Local / World) */
  setLocal(on) { this.local = !!on; StudioUI.renderTools(); StudioUI.status(); },

  // ---------------------------------------------------------------- the handles (Move, Scale, Rotate)
  makeGizmo() {
    const g = new THREE.Group();
    const mat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
    g.userData.move = new THREE.Group(); g.userData.scale = new THREE.Group(); g.userData.rotate = new THREE.Group();
    for (let a = 0; a < 3; a++) {
      for (const s of [1, -1]) {
        // Move: an arrow each way along each axis
        const arrow = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), mat(SD_AXC[a])); shaft.position.y = 0.95;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 14), mat(SD_AXC[a])); tip.position.y = 1.8;
        const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.9, 8), new THREE.MeshBasicMaterial({ visible: false })); grab.position.y = 1.2;
        arrow.add(shaft, tip, grab);
        this.aim(arrow, a, s);
        for (const m of [shaft, tip, grab]) m.userData = { h: 'move', a, s };
        g.userData.move.add(arrow);
        // Scale: a ball on each face
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), mat(SD_AXC[a]));
        ball.userData = { h: 'scale', a, s };
        g.userData.scale.add(ball);
      }
      // Rotate: a ring round each axis
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 6, 48), mat(SD_AXC[a]));
      const grabR = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 6, 48), new THREE.MeshBasicMaterial({ visible: false }));
      for (const m of [ring, grabR]) { if (a === 0) m.rotation.y = Math.PI / 2; else if (a === 1) m.rotation.x = Math.PI / 2; m.userData = { h: 'rotate', a }; }
      g.userData.rotate.add(ring, grabR);
    }
    g.add(g.userData.move, g.userData.scale, g.userData.rotate);
    g.traverse(o => { o.renderOrder = 999; });
    g.visible = false;
    return g;
  },
  /** an arrow (built up +y) along axis a, way s */
  aim(o, a, s) {
    if (a === 0) o.rotation.z = -s * Math.PI / 2;
    else if (a === 2) o.rotation.x = s * Math.PI / 2;
    else if (s < 0) o.rotation.x = Math.PI;
  },
  placeGizmo() {
    const g = this.giz;
    if (!g) return;
    const D = this.drag, vals = D && D.lift ? new Map([...this.view, ...D.lift]) : null;
    const q = D ? D.q : this.frame(this._gq);
    const att = D ? D.att : this.tool === 'move' ? this.attSel() : null;
    if (att) {
      const at = D ? D.attNow : att.pos, k = Math.max(0.35, World.camera.position.distanceTo(at) * 0.075) * (this.touchUi() ? 1.45 : 1);
      g.visible = true;
      g.position.copy(at); g.quaternion.copy(q);
      g.userData.move.visible = true; g.userData.rotate.visible = false; g.userData.scale.visible = false;
      g.userData.move.scale.setScalar(k * 0.8);
      return;
    }
    // (an object in a part selected, a Decal, a label: not its part's handles, as Roblox Studio. A part of a Rig's body: on that)
    const lim = D ? D.limb : this.tool === 'move' || this.tool === 'rotate' ? this.limbSel() : null;
    const bx = this.sel.length && this.tool !== 'select' && (D || !this.obj || lim) ? this.boxIn(lim ? [lim] : this.leaves(), q, vals) : null;
    g.visible = !!bx;
    if (!bx) return;
    // (right where you're looking from: a Camera just put there. Its handles would be all over the view till you move)
    if (!D && World.camera.position.distanceTo(bx.c) < 0.6) { g.visible = false; return; }
    // (the rings stay where the turn goes round while you turn; bigger to grab on a touch screen)
    const at = D && D.h.h === 'rotate' ? D.c : !D && this.tool === 'rotate' ? this.turnAt(bx.c) : bx.c;
    const k = Math.max(0.35, World.camera.position.distanceTo(at) * 0.075) * (this.touchUi() ? 1.45 : 1);
    g.position.copy(at);
    g.quaternion.copy(q);
    g.userData.move.visible = this.tool === 'move';
    g.userData.rotate.visible = this.tool === 'rotate';
    // (a Rig keeps its size: nothing to scale it by)
    g.userData.scale.visible = this.tool === 'scale' && !(this.sel.length === 1 && sdIsRig(this.view.get(this.sel[0])));
    g.userData.move.scale.setScalar(k);
    g.userData.rotate.scale.setScalar(k);
    // (the balls sit just off each face of the selection's box, kept their size on screen)
    const half = bx.half;
    g.userData.scale.children.forEach(ball => {
      const { a, s } = ball.userData;
      ball.position.set(0, 0, 0);
      ball.position.setComponent(a, s * (half.getComponent(a) + 0.5 * k));
      ball.scale.setScalar(k);
    });
  },
  // ---------------------------------------------------------------- welds (welds.js)
  showWelds: false,
  /** the Model tab's Weld (Roblox Studio's): WeldConstraints between what's selected: two parts, those two; more, each two of
      them that touch or overlap. One part: it and the next one clicked; none: the next two clicked (the same one twice: none) */
  weld() {
    if (this.want && this.want.key === 'weld') { this.wantPart(null); return; }
    // (parts of a Rig's body too: a sword, and its RightHand)
    const P = (this.objNow() ? [] : this.leaves().filter(id => sdIsPart(this.view.get(id)))).concat(this.objList().filter(o => o.path.length === 1 && Inst.limb(this.view.get(o.id), o.path)).map(o => o.id + '/' + o.path[0])), nm = id => sduNameOf(this.valOf(id));
    if (P.length > 1) {
      const pairs = P.length === 2 ? Welds.all(this.view).some(({ k }) => P.includes(k.p0) && P.includes(k.p1) && k.p0 !== k.p1) ? [] : [P] : Welds.pairs(P, this.view);
      if (!pairs.length) { UI.toast(P.length === 2 ? 'Those two are welded already.' : 'None of those touch, or they\'re welded already. To weld two that don\'t touch, select just the two.'); Sfx.play('empty', 0.5); return; }
      this.addWelds(pairs);
      return;
    }
    const then = a => this.wantPart({ key: 'weld', limbs: true, say: `Click the part to weld ${nm(a)} to (Esc: never mind)`, done: b => { if (a !== b) this.addWelds([[a, b]]); else UI.toast('The same part twice: nothing welded.'); } });
    if (P.length) then(P[0]); else this.wantPart({ key: 'weld', limbs: true, say: 'Click the first of two parts to weld (Esc: never mind)', done: a => { this.selectAt(a); then(a); } });
  },
  /** a new WeldConstraint for each two of these ([[Part0, Part1]]), in its Part0; one edit */
  addWelds(pairs) {
    const vals = new Map(), cur = id => vals.get(id) || this.view.get(id), got = [];
    for (const [a, b] of pairs) {
      const o = Inst.make('WeldConstraint');
      for (const at of [a, b]) {          // (its Part0 full: in the other)
        const id = Welds.item(at), path = at === id ? [] : [at.slice(id.length + 1)], n = Inst.withAdded(cur(id), path, Object.assign({}, o, { p0: this.refKept(id, a), p1: this.refKept(id, b) }));
        if (n) { vals.set(id, n); got.push({ id, path: path.concat(o.i) }); break; }
      }
    }
    if (!got.length) { UI.toast(`Those parts are full: ${INST_MAX} objects in one at most.`); Sfx.play('empty', 0.5); return; }
    this.put([...vals]);
    if (got.length === 1) this.selectObj(got[0].id, got[0].path); else StudioUI.render(true);
    const all = [...new Set([].concat(...pairs))], still = all.every(id => !id.includes('/') && sdProps(this.view.get(id)).a !== 0);
    StudioUI.out(got.length === 1 ? `Welded ${sduNameOf(this.valOf(pairs[0][0]))} and ${sduNameOf(this.valOf(pairs[0][1]))} (a WeldConstraint).` : `Welded ${all.length} parts with ${got.length} WeldConstraints.`);
    UI.toast((got.length === 1 ? 'Welded.' : `Welded: ${got.length} WeldConstraints.`) + (still ? ' They\'re all Anchored, so they stay put as they are: unanchor them (Alt+A) to have them fall and move as one.' : ''));
    Sfx.play('equip', 0.45);
  },

  // ---------------------------------------------------------------- a part asked for (a PrimaryPart, a weld's Part0 and Part1)
  want: null,
  /** the next part clicked, in the 3D view or the Explorer, is what's asked for, not what's selected (Roblox Studio's Properties
      ask for a part so). w: { key (the field it's for, lit up), say (shown while it waits), ok(id) ('' or why it can't be that
      one), done(id), limbs (true: one of a Rig's body can be it, 'k3f0a1/Head') }; null, or Esc: never mind */
  wantPart(w) {
    if (!w && !this.want) return;
    this.want = w || null;
    this.press = null;
    document.body.classList.toggle('sd-want', !!w);
    this.setHover(null);
    StudioUI.wanting();
  },
  /** a click while a part's asked for: id what's under it (nothing: it goes on waiting). false: none was asked for */
  gotPart(id) {
    const w = this.want;
    if (!w) return false;
    if (!id) return true;
    const no = !sdIsPart(this.valOf(id)) ? 'That isn\'t a part: click a part.' : id.includes('/') && !w.limbs ? 'That\'s a part of a Rig\'s body: it can\'t be that.' : w.ok ? w.ok(id) : '';
    if (no) { UI.toast(no); Sfx.play('empty', 0.5); return true; }
    this.wantPart(null);
    w.done(id);
    return true;
  },

  /** one part selected: the map's, or one of a Rig's body ('k3f0a1/Head'). add: to what is already, or taken off */
  selectAt(id, add) {
    const i = id.indexOf('/');
    if (i < 0) this.select([id], add); else if (add) this.toggle(id.slice(0, i), [id.slice(i + 1)]); else this.selectObj(id.slice(0, i), [id.slice(i + 1)]);
  },
  /** the handle under the pointer: its userData, or null */
  pickHandle(x, y) {
    if (!this.giz || !this.giz.visible) return null;
    this.rayAt(x, y);
    const grp = this.giz.userData[this.tool];
    if (!grp || !grp.visible) return null;
    this.giz.updateMatrixWorld(true);
    const hits = this._ray.intersectObject(grp, true);
    return hits.length ? hits[0].object.userData : null;
  },

  // ---------------------------------------------------------------- the pointer
  down(e) {
    if (!this.on || this.testing) return;
    if (e.pointerType === 'touch') { this.tDown(e); return; }
    if (e.button === 1 && !Input.locked) {
      const R = this.rayAt(e.clientX, e.clientY), t = World.surface(R.origin, R.direction, 120, new THREE.Vector3());
      this.pan = { x: e.clientX, y: e.clientY, k: 2 * Math.tan(World.camera.fov * Math.PI / 360) * clamp(t > 0 ? t : 20, 3, 120) / innerHeight };
      e.preventDefault();
      return;
    }
    if (e.button !== 0 || Input.locked) return;
    if (this.want) { e.preventDefault(); this.gotPart(this.pick(e.clientX, e.clientY, true)); return; }
    if (SdObj.down(e)) { e.preventDefault(); return; }
    const h = this.pickHandle(e.clientX, e.clientY);
    if (h && h.h) { this.startDrag(h, e); e.preventDefault(); return; }
    // (on a part: a drag moves it, as Roblox Studio's; on nothing: a box to select with)
    const on = this.pick(e.clientX, e.clientY, e.altKey);
    this.press = { x: e.clientX, y: e.clientY, add: e.shiftKey || e.ctrlKey || e.metaKey, alt: e.altKey, box: false, on };
    if (e.altKey) e.preventDefault();
  },
  moveP(e) {
    if (!this.on) return;
    if (this.fingers.has(e.pointerId)) { this.tMove(e); return; }
    if (e.pointerType === 'touch') return;
    this.lastPtr = { x: e.clientX, y: e.clientY };
    if (this.pan) { if (e.buttons & 4) this.panTo(e); else this.pan = null; return; }
    if (this.drag) { this.dragTo(e.clientX, e.clientY, e); return; }
    if (SdObj.move(e)) return;
    const p = this.press;
    if (!p) {
      // (what's under the pointer, a few times a second: its lines, paler)
      const now = performance.now();
      if (now - this.hoverT > 45 && !Input.locked) {
        this.hoverT = now;
        const cv = e.target === $('game-canvas');
        if (!cv) SdObj.off();
        const over = cv && (this.want || !SdObj.hover(e.clientX, e.clientY)) ? this.pick(e.clientX, e.clientY, e.altKey || !!this.want) : null;
        this.setHover(over ? (e.altKey || this.want ? over : this.topOf(over)) : null);
      }
      return;
    }
    if (!p.box && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) {
      if (p.on && !p.add) { this.press = null; this.startFree(p, e); return; }
      p.box = true;
    }
    if (p.box) StudioUI.marquee(p.x, p.y, e.clientX, e.clientY);
  },
  up(e) {
    if (!this.on) return;
    if (this.fingers.has(e.pointerId)) { this.tUp(e); return; }
    if (e.pointerType === 'touch') return;
    if (this.pan) { this.pan = null; return; }
    if (this.drag) { this.endDrag(); return; }
    if (SdObj.up(e)) return;
    const p = this.press;
    this.press = null;
    if (!p || e.button !== 0 || e.type === 'pointercancel') { if (p && p.box) StudioUI.marquee(null); return; }
    if (p.box) { StudioUI.marquee(null); this.boxSelect(p.x, p.y, e.clientX, e.clientY, p.add, p.alt); return; }
    const id = this.pick(e.clientX, e.clientY, p.alt);
    // (a part in a Model: the Model, as Roblox Studio's; Alt held: the part itself, a Rig's Head)
    if (id) this.selectAt(p.alt ? id : this.topOf(id), p.add);
    else if (!p.add) this.select([]);
  },
  /** a handle grabbed: what's selected comes out of the map, to be drawn on its own while it moves. The frame (q) and the
      handle's axis in the world (A) stay as they were when it was grabbed */
  /** a part dragged by itself (not a handle), as Roblox Studio's: what's selected (it, first, if it isn't) goes with the
      pointer. Auto Align on: resting on whatever's under the pointer, against its face, snapped to the grid along it; off:
      sliding at the height it was grabbed at */
  startFree(p, e) {
    const t = p.alt ? Welds.item(p.on) : this.topOf(p.on);
    if (!this.sel.includes(t)) this.select([t]);
    const ids = this.leaves(), start = new Map(Welds.mates(ids, this.view).map(id => [id, this.view.get(id)])), bx = this.boxOf(ids);
    if (!bx || !ids.length) return;
    if (ids.some(id => sdProps(this.view.get(id)).l)) { UI.toast('A Locked part doesn\'t move: unlock it first (Properties).'); return; }
    const ray = this.rayAt(p.x, p.y), grab = new THREE.Vector3();
    if (!ray.intersectBox(new THREE.Box3(bx.lo, bx.hi), grab)) grab.copy(bx.c);
    this.drag = { h: { h: 'free' }, q: new THREE.Quaternion(), A: null, start, models: this.modelsIn(), lift: new Map(start), c: bx.c.clone(), half: bx.hi.clone().sub(bx.lo).multiplyScalar(0.5),
      grab: grab.clone().sub(bx.c), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -grab.y), p0: grab.clone(), x0: e.clientX, y0: e.clientY, sentT: 0, ang: 0, free: !!e.shiftKey };
    this.setHover(null);
    this.rebuild();
    this.dragTo(e.clientX, e.clientY, e);
  },
  startDrag(h, e) {
    const at = h.h === 'move' ? this.attSel() : null;
    if (at) {
      // (an Attachment's Move handles: its Position is in the frame of what it goes by)
      const q = this.frame(new THREE.Quaternion()), A = SD_AX[h.a].clone().applyQuaternion(q), camDir = new THREE.Vector3();
      this.drag = { h, q, A, att: at, attNow: at.pos.clone(), start: new Map([[at.id, at.v]]), lift: new Map([[at.id, at.v]]), c: at.pos.clone(), half: new THREE.Vector3(),
        x0: e.clientX, y0: e.clientY, sentT: 0, ang: 0, free: !!e.shiftKey };
      this.lastPtr = { x: e.clientX, y: e.clientY };
      World.camera.getWorldDirection(camDir);
      const n = camDir.clone().sub(A.clone().multiplyScalar(camDir.dot(A)));
      if (n.lengthSq() < 1e-6) n.set(A.y, A.z, A.x);
      this.drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), at.pos);
      this.drag.p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(this.drag.plane, new THREE.Vector3());
      this.rebuild();
      return;
    }
    const start = new Map(), ids = this.leaves();
    // (moved or turned, a part takes what's joined to it by a Weld along; scaled, not: that goes where it belongs after, put)
    for (const id of h.h === 'scale' ? ids : Welds.mates(ids, this.view)) start.set(id, this.view.get(id));
    const q = this.frame(new THREE.Quaternion()), limb = h.h === 'scale' ? null : this.limbSel(), bx = this.boxIn(limb ? [limb] : ids, q);
    if (!bx) return;
    const A = SD_AX[h.a].clone().applyQuaternion(q);
    // (group: Scale on a Model or several things, evenly, Roblox Studio's; half: the box's half sizes then; c: its middle, or
    // what a turn goes round)
    const mid = h.h === 'rotate' ? this.turnAt(bx.c).clone() : bx.c.clone();
    this.drag = { h, q, A, start, limb, models: this.modelsIn(), lift: new Map(start), c: mid, half: bx.half.clone(), group: this.groupScale(), x0: e.clientX, y0: e.clientY, sentT: 0, ang: 0,
      free: !!e.shiftKey, both: !!(e.ctrlKey || e.metaKey) };
    this.lastPtr = { x: e.clientX, y: e.clientY };
    if (h.h !== 'rotate') {
      const camDir = new THREE.Vector3();
      World.camera.getWorldDirection(camDir);
      const n = camDir.clone().sub(A.clone().multiplyScalar(camDir.dot(A)));
      if (n.lengthSq() < 1e-6) n.set(A.y, A.z, A.x);
      this.drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), bx.c);
      this.drag.p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(this.drag.plane, new THREE.Vector3());
    } else {
      // (the ring's plane, and two ways across it the angle round it is measured from)
      const D = this.drag, w = Math.abs(A.x) < 0.9 ? SD_AX[0] : SD_AX[1];
      D.U = w.clone().sub(A.clone().multiplyScalar(w.dot(A))).normalize();
      D.V = A.clone().cross(D.U);
      D.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A.clone(), mid);
      const p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(D.plane, new THREE.Vector3());
      D.a0 = p0 ? this.angleOn(p0, D) : 0;
    }
    this.rebuild();
  },
  /** R / T as a part's dragged (Roblox Studio's): it turned round (a: 1) or tipped over (0) a quarter, still under the pointer */
  turnDrag(a) {
    const D = this.drag;
    if (D.h.h !== 'free') return;
    const qr = new THREE.Quaternion().setFromAxisAngle(SD_AX[a], Math.PI / 2);
    D.was = D.was || D.start;
    D.start = this.turned(D.start, SD_AX[a], Math.PI / 2, D.c);
    D.qr = qr.clone().multiply(D.qr || new THREE.Quaternion());
    const bx = this.boxOf(this.leaves(), D.start);
    D.c = bx.c.clone(); D.half = bx.hi.clone().sub(bx.lo).multiplyScalar(0.5); D.grab.applyQuaternion(qr);
    Sfx.play('click', 0.35);
    if (this.lastPtr) this.dragTo(this.lastPtr.x, this.lastPtr.y);
  },
  /** the camera d units in (or out) the way it looks: the wheel's, Ctrl+= and Ctrl+- */
  zoom(d) {
    const c = this.cam;
    c.x -= Math.sin(c.yaw) * Math.cos(c.pitch) * d; c.y += Math.sin(c.pitch) * d; c.z -= Math.cos(c.yaw) * Math.cos(c.pitch) * d;
  },
  /** the middle button held (Roblox Studio's): the camera slides, what was under the pointer staying under it */
  panTo(e) {
    const P = this.pan, c = this.cam, k = P.k, dx = (e.clientX - P.x) * k, dy = (e.clientY - P.y) * k, r = new THREE.Vector3(), u = new THREE.Vector3();
    World.camera.matrixWorld.extractBasis(r, u, new THREE.Vector3());
    c.x += -r.x * dx + u.x * dy; c.y += -r.y * dx + u.y * dy; c.z += -r.z * dx + u.z * dy;
    P.x = e.clientX; P.y = e.clientY;
  },
  /** where a point is round the turning ring (radians, the way the right hand turns round its axis) */
  angleOn(p, D) { const d = p.clone().sub(D.c); return Math.atan2(d.dot(D.V), d.dot(D.U)); },
  /** a drag's distance in the Move step's steps (Shift held while dragging: none, as Roblox Studio's) */
  snapTo(d) { const s = this.drag && this.drag.free ? 0 : this.snap; return s > 0 ? sdR(Math.round(d / s) * s) : d; },      // (sdR: a typed step's steps come out exact, 0.9 not 0.8999…)
  dragTo(x, y, e) {
    const D = this.drag, h = D.h;
    // (Roblox Studio's keys while dragging: Shift, no snapping; Ctrl on Scale, both sides at once, its middle staying put)
    if (e && e.pointerType === 'mouse' && e.type === 'pointermove') { D.free = !!e.shiftKey; D.both = !!(e.ctrlKey || e.metaKey); }
    const p = this.rayAt(x, y).intersectPlane(D.plane, new THREE.Vector3());
    if (!p) return;
    const lift = new Map();
    if (h.h === 'free') {
      const c = this.freeTo(x, y, D);
      if (!c) return;
      const dx = sdR(c.x - D.c.x), dy = sdR(c.y - D.c.y), dz = sdR(c.z - D.c.z);
      for (const [id, v] of D.start) {
        if (sdIsPart(v)) { const n = v.slice(); n[0] = sdR(v[0] + dx); n[1] = sdR(v[1] + dy); n[2] = sdR(v[2] + dz); lift.set(id, n); }
        else lift.set(id, Object.assign({}, v, { x: sdR(v.x + dx), y: sdR(v.y + dy), z: sdR(v.z + dz) }));
      }
    } else if (h.h === 'move' && D.att) {
      if (!D.p0) return;
      const d = this.snapTo(p.clone().sub(D.p0).dot(D.A)), v = D.att.v, w = D.att.pos.clone().addScaledVector(D.A, d);
      D.attNow.copy(w);
      const loc = w.sub(D.att.p).applyQuaternion(D.att.q.clone().invert());
      lift.set(D.att.id, Inst.withKid(v, D.att.path, k => { k.pos = [sdR(loc.x), sdR(loc.y), sdR(loc.z)]; return k; }));
    } else if (h.h === 'move') {
      if (!D.p0) return;
      const d = this.snapTo(p.clone().sub(D.p0).dot(D.A)), dx = D.A.x * d, dy = D.A.y * d, dz = D.A.z * d;
      for (const [id, v] of D.start) {
        if (sdIsPart(v)) { const n = v.slice(); n[0] = sdR(v[0] + dx); n[1] = sdR(v[1] + dy); n[2] = sdR(v[2] + dz); lift.set(id, n); }
        else lift.set(id, Object.assign({}, v, { x: sdR(v.x + dx), y: sdR(v.y + dy), z: sdR(v.z + dz) }));
      }
    } else if (h.h === 'scale' && D.group) {
      // a group (a Model, a Folder, several things): every way at once by the same amount, as Roblox Studio's (one
      // axis alone would skew a part at an angle). The box's far side stays put (Ctrl: its middle); each part grows
      // and moves out from there, a start only moves
      if (!D.p0) return;
      const d = this.snapTo(p.clone().sub(D.p0).dot(D.A)), ext = 2 * D.half.getComponent(h.a);
      if (!(ext > 1e-6)) return;
      let small = Infinity;
      for (const [id, v] of D.start) if (sdIsPart(v) && !this.rigOver(id, D.start)) small = Math.min(small, v[3], v[4], v[5]);
      const k = Math.max((ext + d * h.s * (D.both ? 2 : 1)) / ext, small < Infinity ? 0.02 / small : 0.01, 0.01);
      const at = D.both ? D.c.clone() : D.c.clone().addScaledVector(D.A, -h.s * D.half.getComponent(h.a));
      for (const [id, v] of this.scaledAll(D.start, k, at)) lift.set(id, v);
      D.k = k;
    } else if (h.h === 'scale') {
      if (!D.p0) return;
      const d = this.snapTo(p.clone().sub(D.p0).dot(D.A));
      for (const [id, v] of D.start) {
        if (!sdIsPart(v)) { lift.set(id, v); continue; }
        // (along its own axis lying nearest the handle's; its middle moves half the growth toward the handle's side, or
        // with Ctrl, it grows both ways and stays where it is)
        const own = this.ownAxis(sdQuat(v, this._q), D.A), n = v.slice(), min = Math.max(0.05, this.snap || 0.05), was = v[3 + own.i];
        const size = Math.max(min, sdR(was + d * h.s * (D.both ? 2 : 1))), mv = D.both ? 0 : h.s * (size - was) / 2;
        n[3 + own.i] = size;
        sdShapeSize(n, own.i);
        n[0] = sdR(v[0] + own.dir.x * mv); n[1] = sdR(v[1] + own.dir.y * mv); n[2] = sdR(v[2] + own.dir.z * mv);
        lift.set(id, n);
      }
    } else {
      // Rotate: by the Turn snap's steps (any angle with it off, or Shift held), round the ring's axis through the selection's middle
      const ang = this.angleOn(p, D), dA = Math.atan2(Math.sin(ang - D.a0), Math.cos(ang - D.a0));
      const st = D.free ? 0 : this.turnSnap * PART_D2R, th = st > 0 ? Math.round(dA / st) * st : dA;
      if (Math.abs(th - D.ang) < 1e-9) return;
      D.ang = th;
      for (const [id, v] of this.turned(D.start, D.A, th, D.c)) lift.set(id, v);
      StudioUI.turnTip(th / PART_D2R, x, y);
    }
    D.lift = lift;
    // (the others see it move: a few times a second, as plain changes; the end of it is the one that's undone)
    const now = performance.now();
    if (now - D.sentT > 120) { D.sentT = now; this.commit([...lift].map(([id, v]) => ['s', id, v]), 0); D.sent = true; }
    else this.drawOverlays();
  },
  endDrag() {
    const D = this.drag;
    this.drag = null;
    StudioUI.turnTip(null);
    if (!D) return;
    if (D.was) D.start = D.was;          // (turned as it was dragged: from how it was at first)
    const changed = [...D.lift].filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(D.start.get(id)));
    // (a Model scaled with the handles: its Scale (Properties) goes with it, as Roblox's, and those of the Models in it; turned:
    // their Orientation)
    const mods = changed.length ? (D.models || []).filter(id => this.view.has(id)) : [];
    if (D.group && D.k && Math.abs(D.k - 1) > 1e-6) for (const id of mods) if (!this.rigOver(id, D.start)) changed.push([id, this.groupSc(this.view.get(id), D.k)]);
    const qr = D.h.h === 'rotate' && D.ang ? new THREE.Quaternion().setFromAxisAngle(D.A, D.ang) : D.qr;
    if (qr) for (const id of mods) changed.push([id, this.groupOri(this.view.get(id), qr)]);
    if (changed.length) { this.put(changed, { before: D.start }); Sfx.play('click', 0.35); }
    else if (D.sent) this.put([...D.start], { noHist: true, quiet: true });
    this.rebuild();
  },
  /** where a free drag (startFree) puts the middle of what's dragged, the pointer at (x, y): null, nowhere */
  freeTo(x, y, D) {
    const ray = this.rayAt(x, y), st = D.free ? 0 : this.snap, sn = v => (st > 0 ? Math.round(v / st) * st : v);
    if (this.autoAlign) {
      const n = new THREE.Vector3(), t = World.surface(ray.origin, ray.direction, 2000, n);
      if (t > 0) {
        const hit = ray.origin.clone().addScaledVector(ray.direction, t);
        // (its side against the face it's over: out along the face's normal as far as it reaches that way; where it was
        // grabbed kept under the pointer, along the face; snapped to the grid along the face)
        const reach = Math.abs(n.x) * D.half.x + Math.abs(n.y) * D.half.y + Math.abs(n.z) * D.half.z;
        const along = D.grab.clone().sub(n.clone().multiplyScalar(D.grab.dot(n)));
        const c = hit.sub(along).addScaledVector(n, reach + 0.001);
        for (const k of ['x', 'y', 'z']) if (Math.abs(n[k]) < 0.1) c[k] = sn(c[k] - D.half[k]) + D.half[k];
        return c;
      }
    }
    const p = ray.intersectPlane(D.plane, new THREE.Vector3());
    if (!p || p.distanceTo(ray.origin) > 3000) return null;
    return new THREE.Vector3(D.c.x + sn(p.x - D.p0.x), D.c.y, D.c.z + sn(p.z - D.p0.z));
  },
  /** of a part turned q, its own axis lying nearest the world way A: { i (0-2), dir (that axis in the world, pointing A's way) } */
  ownAxis(q, A) {
    let best = -1, i = 0;
    const dir = new THREE.Vector3(), t = new THREE.Vector3();
    for (let k = 0; k < 3; k++) {
      t.copy(SD_AX[k]).applyQuaternion(q);
      const d = t.dot(A);
      if (Math.abs(d) > best) { best = Math.abs(d); i = k; dir.copy(t).multiplyScalar(d < 0 ? -1 : 1); }
    }
    return { i, dir };
  },
  /** values turned th radians round the world way A through c: a part's Orientation turned with it, a start's facing (it
      stays upright) */
  turned(vals, A, th, c) {
    const out = new Map(), qr = new THREE.Quaternion().setFromAxisAngle(A, th), p = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const [id, v] of vals) {
      if (sdIsPart(v)) {
        p.set(v[0], v[1], v[2]).sub(c).applyQuaternion(qr).add(c);
        const n = sdWithQuat(v, q.copy(qr).multiply(sdQuat(v, this._q)));
        n[0] = sdR(p.x); n[1] = sdR(p.y); n[2] = sdR(p.z);
        out.set(id, n);
      } else {
        p.set(v.x, v.y, v.z).sub(c).applyQuaternion(qr).add(c);
        const f = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)).applyQuaternion(qr);
        const yaw = Math.hypot(f.x, f.z) > 1e-6 ? Math.atan2(-f.x, -f.z) : v.yaw;
        out.set(id, Object.assign({}, v, { x: sdR(p.x), y: sdR(p.y), z: sdR(p.z), yaw: sdR(yaw) }));
      }
    }
    return out;
  },
  /** a part or a start (a copy) scaled k times out from the point at (o: a vector to use): a part's sizes times k, its turn
      the same; a BillboardGui's size and offset and a PointLight's reach with it, as Roblox's Model scaling takes what's
      in a part along */
  scaledBy(v, k, at, o) {
    o = o || new THREE.Vector3();
    if (sdIsPart(v)) {
      o.set(v[0], v[1], v[2]).sub(at).multiplyScalar(k).add(at);
      let n = v.slice();
      n[0] = sdR(o.x); n[1] = sdR(o.y); n[2] = sdR(o.z);
      n[3] = Math.max(0.01, sdR(v[3] * k)); n[4] = Math.max(0.01, sdR(v[4] * k)); n[5] = Math.max(0.01, sdR(v[5] * k));
      const kids = Inst.kids(v), any = l => (l || []).some(c => SD_SCALES[c.c] || any(c.k));
      if (any(kids)) n = sdWithProps(n, { k: this.grown(kids, k) });
      return n;
    }
    if (!sdIsSpot(v)) return v;
    o.set(v.x, v.y, v.z).sub(at).multiplyScalar(k).add(at);
    return Object.assign({}, v, { x: sdR(o.x), y: sdR(o.y), z: sdR(o.z) });
  },
  /** the Rig among these (a Map by id) that a thing's in, however deep; null: none. A Rig keeps its size, as its body does, and so does
      what's in it: a sword stays in its hand */
  rigOver(id, m) { for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) if (sdIsRig(this.view.get(p))) return m.has(p) ? p : null; return null; },
  /** all of these (a Map: id, as it was) scaled k times out from at; what's in a Rig of them goes where that goes */
  scaledAll(start, k, at) {
    const o = new THREE.Vector3(), out = new Map(), rigs = [...start.values()].some(sdIsRig);
    for (const [id, v] of start) {
      const w = rigs ? start.get(this.rigOver(id, start)) : null;
      if (!w) { out.set(id, this.scaledBy(v, k, at, o)); continue; }
      const n = this.scaledBy(w, k, at, o), dx = n.x - w.x, dy = n.y - w.y, dz = n.z - w.z;
      if (sdIsPart(v)) { const c = v.slice(); c[0] = sdR(v[0] + dx); c[1] = sdR(v[1] + dy); c[2] = sdR(v[2] + dz); out.set(id, c); }
      else out.set(id, sdIsSpot(v) ? Object.assign({}, v, { x: sdR(v.x + dx), y: sdR(v.y + dy), z: sdR(v.z + dz) }) : v);
    }
    return out;
  },
  /** what's in something scaled k times: lengths however deep, an Attachment's place, a Weld's C0 and C1 (from all its properties: what's
      kept hasn't those at their defaults) */
  grown(list, k) {
    return list.map(c => {
      const F = SD_SCALES[c.c], out = Object.assign({}, c);
      if (F) { const full = instFull(c); for (const [key, ty, op, def] of INST_SCHEMA[c.c].p) if (F.includes(key)) out[key] = instVal(Array.isArray(full[key]) ? full[key].map(x => x * k) : full[key] * k, ty, op, def); }
      if (c.k) out.k = this.grown(c.k, k);
      return out;
    });
  },
  /** a Model (a copy) with its Scale k times what it was, and what's straight in it (an Attachment) */
  groupSc(g, k) {
    const sc = sdR((g.sc || 1) * k), ng = Object.assign({}, g.k && Math.abs(k - 1) > 1e-9 ? Inst.withList(g, this.grown(g.k, k)) : g);
    if (sc === 1) delete ng.sc; else ng.sc = sc;
    return ng;
  },
  /** a Model's Scale (Properties, Roblox's Model.Scale): what's in it scaled from where it is to k, round its pivot */
  scaleGroup(id, k) {
    const g = this.view.get(id);
    if (!sdIsGroup(g) || !(k > 0)) return;
    const was = g.sc || 1, by = k / was, ids = this.leaves([id]), pv = this.pivotOf(id);
    if (!pv || Math.abs(by - 1) < 1e-6) return;
    const from = new Map(ids.map(c => [c, this.view.get(c)])), ch = [...this.scaledAll(from, by, pv.p)];
    for (const m of this.modelsIn([id])) if (!this.rigOver(m, from)) ch.push([m, m === id ? Object.assign(this.groupSc(g, by), sdR(k) === 1 ? {} : { sc: sdR(k) }) : this.groupSc(this.view.get(m), by)]);
    if (sdR(k) === 1) delete ch.find(([i]) => i === id)[1].sc;
    this.put(ch);
  },
  /** a Model's Orientation (Properties, as Roblox Studio's Model has; their ask, 2026-12-21: "model should also have
      Orientation in the properties like roblox studio"): what's in it turned from the way it was to o ([x, y, z] degrees,
      Roblox's order), round its pivot: its PrimaryPart's Orientation is o then */
  orientGroup(id, o) {
    const g = this.view.get(id);
    if (!sdIsGroup(g) || g.g !== 'm' || !Array.isArray(o) || o.length !== 3 || !o.every(Number.isFinite)) return;
    const ids = this.leaves([id]), pv = this.pivotOf(id), oo = o.map(x => Math.round(x * 100) / 100), ch = [];
    const qd = instQuat(o).multiply((pv ? pv.q : instQuat(g.o || [0, 0, 0])).clone().invert());
    if (qd.w < 0) { qd.x = -qd.x; qd.y = -qd.y; qd.z = -qd.z; qd.w = -qd.w; }
    const ang = 2 * Math.acos(clamp(qd.w, -1, 1)), s = Math.sqrt(Math.max(0, 1 - qd.w * qd.w)), turns = ang > 1e-6 && s > 1e-9;
    if (pv && turns) ch.push(...this.turned(new Map(ids.map(c => [c, this.view.get(c)])), new THREE.Vector3(qd.x / s, qd.y / s, qd.z / s), ang, pv.p));
    // (the PrimaryPart's as it was typed, not another way of saying the same turn)
    const p = pv && pv.part && ch.find(([c]) => c === pv.part);
    if (p) p[1] = sdWithOri(p[1], oo);
    for (const m of this.modelsIn([id])) {
      let ng = turns ? this.groupOri(this.view.get(m), qd) : Object.assign({}, this.view.get(m));
      if (m === id && !(pv && pv.part)) { if (oo.every(x => x === 0)) delete ng.o; else ng.o = oo; }
      if (JSON.stringify(ng) !== JSON.stringify(this.view.get(m))) ch.push([m, ng]);
    }
    if (ch.length) this.put(ch);
  },
  /** a Model (a copy) with its Orientation after it's been turned by qr */
  groupOri(g, qr) {
    const e = new THREE.Euler().setFromQuaternion(qr.clone().multiply(instQuat(g.o || [0, 0, 0])), 'YXZ'), D = 180 / Math.PI;
    const o = [e.x * D, e.y * D, e.z * D].map(x => { const r = Math.round(x * 100) / 100; return Math.abs(r) < 0.005 ? 0 : r; }), ng = Object.assign({}, g);
    if (o.every(x => x === 0)) delete ng.o; else ng.o = o;
    return ng;
  },
  /** a Camera's part (a copy) where the camera is now, facing the way it does */
  tcamAtView(v) {
    const C = World.camera, n = v.slice(), e = new THREE.Euler().setFromQuaternion(C.quaternion, 'YXZ'), D = 180 / Math.PI;
    n[0] = sdR(C.position.x); n[1] = sdR(C.position.y); n[2] = sdR(C.position.z);
    return sdWithOri(n, [e.x * D, e.y * D, e.z * D]);
  },
  /** the selected Camera put where the camera is now (Set From View) */
  tcamSet(id) { const v = this.view.get(id); if (sdIsPart(v)) { this.put([[id, this.tcamAtView(v)]]); UI.toast(`The ${v[10] || 'Camera'} is where you're looking from now.`); } },
  /** the camera put where a Camera is, looking its way (Look Through): what the map's picture, or its ViewportFrame, shows */
  tcamLook(id) {
    const v = this.view.get(id);
    if (!sdIsPart(v)) return;
    const e = new THREE.Euler().setFromQuaternion(sdQuat(v, new THREE.Quaternion()), 'YXZ');
    Object.assign(this.cam, { x: v[0], y: v[1], z: v[2], yaw: e.y, pitch: clamp(e.x, -1.55, 1.55) });
    const f = sdProps(v).fov || 70;
    if (World.camera.fov !== f) { this.fovWas = this.fovWas || World.camera.fov; World.camera.fov = f; World.camera.updateProjectionMatrix(); }
    UI.toast(`Looking through the ${v[10] || 'Camera'}${isThumbCam(v) ? ': this is the map\'s picture' : ''}. Move to look round again.`);
  },
  /** a ScreenId no QueueScreen has (nor any in also): screen1, screen2... */
  freeScreenId(also) {
    const used = new Set([...this.view.values()].filter(x => sdIsPart(x) && sdProps(x).cn === 'QueueScreen').map(x => sdProps(x).qi));
    for (let i = 1; ; i++) if (!used.has('screen' + i) && !(also && also.has('screen' + i))) return 'screen' + i;
  },
  /** the QueueScreen selected renamed (its ScreenId): the QueuePads linked to it stay linked (as an ObjectValue does) */
  renameScreen(id, qi) {
    const v = this.view.get(id), old = sdIsPart(v) && sdProps(v).qi;
    if (!old || old === qi) return true;
    for (const [i, x] of this.view) if (i !== id && sdIsPart(x) && sdProps(x).cn === 'QueueScreen' && sdProps(x).qi === qi) return false;
    const ch = [[id, sdWithProps(v, { qi })]];
    for (const [i, x] of this.view) if (sdIsPart(x) && sdProps(x).cn === 'QueuePad' && sdProps(x).qs === old) ch.push([i, sdWithProps(x, { qs: qi })]);
    this.put(ch);
    return true;
  },
  /** the Attachment selected (in the Explorer): { id (the item it's in), path, v (that), k (it), pos (where it is), p, q (where what it goes
      by is, and its turn: attBase) }, or null: none, or it's nowhere in the world (in a storage, a GUI) */
  attSel() {
    const ob = this.objNow();
    if (!ob || !ob.kid || ob.kid.c !== 'Attachment') return null;
    const v = this.drag && this.drag.lift && this.drag.lift.get(this.obj.id) || ob.v, b = this.attBase(v, this.obj.id, this.obj.path);
    if (!b) return null;
    const f = Inst.find(v, this.obj.path), k = f ? instFull(f.kid) : instFull(ob.kid);
    return { id: this.obj.id, path: this.obj.path.slice(), v, k, p: b.p, q: b.q, pos: instAttPos(k, b.p, b.q, new THREE.Vector3()) };
  },
  /** what the Attachment at path in item id (v) goes by (their ask, 2026-12-23: "the attachment should be able to be add in anywhere like
      roblox studio"): where that is and its turn, { p, q }; null: it isn't in the world */
  attBase(v, id, path) {
    const f = Inst.find(v, path);
    let b = f && this.itemAt(id);
    for (const k of f ? f.chain.slice(0, -1) : []) {
      if (!b) break;
      const t = INST_SCHEMA[k.c].t;
      if (k.c === 'Attachment') b = { p: instAttPos(k, b.p, b.q, new THREE.Vector3()), q: b.q.clone().multiply(instQuat(k.ori)) };
      else if (k.c === 'Part' && sdIsRig(v)) b = { p: new THREE.Vector3(...k.pos), q: instQuat(k.ori) };          // (one of a Rig's body: where that has it)
      else if (t === 'gui' || t === 'obj') b = null;
    }
    return b || null;
  },
  /** where what's straight in item id goes by, and its turn: a part's middle, a Model's pivot, a Rig's HumanoidRootPart; in a Folder, what
      that's in; in the Workspace, the world (world: true). null: a storage, a service. vals: the parts as a drag has them (all of them) */
  itemAt(id, vals) {
    const v = vals && vals.get(id) || this.view.get(id);
    if (sdIsPart(v)) return { p: new THREE.Vector3(v[0], v[1], v[2]), q: sdQuat(v, new THREE.Quaternion()) };
    if (sdIsRig(v)) return { p: new THREE.Vector3(v.x, v.y + 1.5, v.z), q: new THREE.Quaternion().setFromAxisAngle(SD_AX[1], v.yaw) };
    if (!v || (sdIsSvc(v) && v.u !== 'ws')) return null;
    for (let i = id, n = 0; i && n < 64; n++) {
      const g = this.view.get(i);
      if (sdIsRig(g)) return this.itemAt(i, vals);
      if (!sdIsGroup(g)) break;
      if (g.g === 'm') { const pv = this.pivotOf(i, vals); return { p: pv ? pv.p : new THREE.Vector3(), q: pv ? pv.q : this.pivotTurn(i, vals) }; }
      i = sdParent(g);
    }
    return { p: new THREE.Vector3(), q: new THREE.Quaternion(), world: true };
  },
  /** the Models and Folders selected, named n */
  renameGroup(n) {
    const ch = this.sel.filter(id => sdIsGroup(this.view.get(id)) && this.view.get(id).n !== n).map(id => [id, Object.assign({}, this.view.get(id), { n })]);
    if (ch.length) this.put(ch);
  },
  /** a Model's Position (Properties: its pivot's) moved to `to` along an axis (units): all that's in it with it */
  moveGroup(id, axis, to) {
    const ids = this.leaves([id]), pv = this.pivotOf(id);
    if (!pv) return;
    const d = to - pv.p.getComponent(axis);
    if (Math.abs(d) < 1e-6) return;
    this.put(ids.map(c => {
      const v = this.view.get(c);
      if (sdIsPart(v)) { const n = v.slice(); n[axis] = sdR(n[axis] + d); return [c, n]; }
      return [c, Object.assign({}, v, { ['xyz'[axis]]: sdR(v['xyz'[axis]] + d) })];
    }));
  },
  /** Ctrl+R / Ctrl+T: what's selected, turned round (y) or tipped over (x) a quarter, round its middle */
  turnSel(a) {
    if (!this.sel.length) return;
    const ids = this.leaves(), vals = new Map(ids.map(id => [id, this.view.get(id)])), bx = this.boxOf(ids);
    if (!bx) return;
    const qr = new THREE.Quaternion().setFromAxisAngle(SD_AX[a], Math.PI / 2);
    this.put([...this.turned(vals, SD_AX[a], Math.PI / 2, this.turnAt(bx.c))].concat(this.modelsIn().map(id => [id, this.groupOri(this.view.get(id), qr)])));
    Sfx.play('click', 0.4);
  },

  // ---------------------------------------------------------------- Insert, clipboard, delete
  /** where a new part goes: on what the middle of the screen looks at, else in front of you on the ground */
  aimPoint() {
    const cam = World.camera, d = new THREE.Vector3();
    cam.getWorldDirection(d);
    const o = cam.position.clone(), n = new THREE.Vector3();
    const t = World.surface(o, d, 300, n);
    if (t > 0) return { p: o.add(d.multiplyScalar(t)), n };
    const p = cam.position.clone().add(d.setY(0).normalize().multiplyScalar(14));
    p.y = 0;
    return { p, n: new THREE.Vector3(0, 1, 0) };
  },
  /** a ready-made Model (SD_INSERT's many: its parts, as maps.js makes them) standing where the screen's middle looks,
      as it is (Ctrl+R turns it), selected */
  insertMany(kind, pid) {
    const t = SD_INSERT[kind], { p } = this.aimPoint(), s = this.snap || 0.5, sn = v => Math.round(v / s) * s;
    const parts = t.many();
    let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity, ly = Infinity;
    for (const b of parts) { lx = Math.min(lx, b[0] - b[3] / 2); hx = Math.max(hx, b[0] + b[3] / 2); lz = Math.min(lz, b[2] - b[5] / 2); hz = Math.max(hz, b[2] + b[5] / 2); ly = Math.min(ly, b[1] - b[4] / 2); }
    const dx = sn(p.x - (lx + hx) / 2), dz = sn(p.z - (lz + hz) / 2), dy = Math.max(0, p.y) - ly, gid = sdNewId();
    const ch = [[gid, Object.assign({ g: 'm', n: t.n }, pid && sdHasItems(this.view.get(pid)) ? { p: pid } : {})]];
    for (const b of parts) {
      let v = [sdR(b[0] + dx), sdR(b[1] + dy), sdR(b[2] + dz), b[3], b[4], b[5], '#' + new THREE.Color(b[6]).getHexString(), b[7] || 'stud', b[8] !== false, b[9] || 0];
      if (typeof b[10] === 'string' && b[10]) v = sdWithName(v, b[10]);
      const pr = b[12] && typeof b[12] === 'object' ? JSON.parse(JSON.stringify(b[12])) : {};
      if (pr.k) { const k = instCleanList(pr.k); pr.k = k.length ? k : null; }
      pr.g = null; pr.p = gid;
      ch.push([sdNewId(), sdWithProps(v, pr)]);
    }
    this.put(ch);
    if (pid) StudioUI.openTo(pid);
    this.select([gid]);
    if (this.tool === 'select') this.setTool('move');
    StudioUI.out(`Inserted a ${t.n} (a Model of ${parts.length} parts: Alt+click one to pick it alone, Ctrl+U to take them apart).`);
    Sfx.play('equip', 0.45);
  },
  /** a part, a start, a Model or a Folder in (pid: in that Model or Folder, the Explorer's +; else the Workspace) */
  insert(kind, pid) {
    if (kind === 'model' || kind === 'folder') { this.insertGroup(kind === 'model' ? 'm' : 'f', pid); return; }      // ('f' alone: the FFA start)
    if (SD_INSERT[kind] && SD_INSERT[kind].many) { this.insertMany(kind, pid); return; }
    const { p, n } = this.aimPoint(), id = sdNewId(), s = this.snap || 0.5, sn = v => Math.round(v / s) * s;
    let v;
    if (SD_SIDES[kind]) v = { sp: kind, x: sdR(sn(p.x)), y: sdR(Math.max(0, p.y)), z: sdR(sn(p.z)), yaw: sdR(this.cam.yaw + Math.PI) };
    else if (kind === 'rigd' || kind === 'rign') {
      // (a Rig, facing you, standing where the middle of the screen looks: Roblox's Rig Builder puts its in front of the camera)
      const R = SD_RIGS[kind === 'rigd' ? 'd' : 'n'];
      v = { rg: kind === 'rigd' ? 'd' : 'n', x: sdR(sn(p.x)), y: sdR(Math.max(0, p.y)), z: sdR(sn(p.z)), yaw: sdR(this.cam.yaw), n: R.n, hp: R.hp, mhp: R.mhp };
    }
    else {
      const t = SD_INSERT[kind];
      if (!t) return;
      v = [0, 0, 0, ...t.v.slice(0, 7)];
      // (resting on what was hit: the middle that far out of the face, along its normal)
      v[0] = sdR(sn(p.x + n.x * v[3] / 2)); v[2] = sdR(sn(p.z + n.z * v[5] / 2));
      v[1] = sdR(Math.max(v[4] / 2, p.y + (n.y > 0.5 ? v[4] / 2 : n.y * v[4] / 2)));
      v[10] = t.n;
      if (t.p) v = sdWithProps(v, t.p);
      if (t.k) v = sdWithProps(v, { k: t.k(v) });          // (a ready-made one's objects: a sign's SurfaceGui, the range door's prompt)
      // (a new QueueScreen with its picture (its Front) toward you, square to the map)
      if (kind === 'qscreen') { const y = Math.round(((this.cam.yaw + Math.PI) * 180 / Math.PI) / 90) * 90, yn = ((y % 360) + 540) % 360 - 180; v = sdWithProps(sdWithName(yn ? sdWithOri(v, [0, yn, 0]) : v, 'QueueScreen'), { qi: this.freeScreenId() }); }
      else if (kind === 'tcam' || kind === 'cam') v = this.tcamAtView(v);
      else if (kind === 'qpad') {
        // (a new pad linked to a screen no pad has yet, if there's one: the one you'd link it to)
        const used = new Set([...this.view.values()].filter(x => sdIsPart(x) && sdProps(x).cn === 'QueuePad').map(x => sdProps(x).qs));
        const free = [...this.view.values()].find(x => sdIsPart(x) && sdProps(x).cn === 'QueueScreen' && sdProps(x).qi && !used.has(sdProps(x).qi));
        if (free) v = sdWithProps(v, { qs: sdProps(free).qi });
      }
    }
    if (pid && sdHasItems(this.view.get(pid))) { v = sdWithParent(v, pid); StudioUI.openTo(pid); }
    this.put([[id, v]]);
    this.select([id]);
    if (this.tool === 'select') this.setTool('move');
    Sfx.play('equip', 0.5);
  },
  /** Ctrl+C: parts, Models, the objects in them (their ask, 2026-12-22: "the inner instances ... should also have the same things
      as the parts like select copy or select multiple and copy"), or all of them at once: one clipboard for them all */
  copy() {
    const objs = this.taken(this.objTops()), roots = this.obj ? [] : this.roots();
    if (!objs.length && !roots.length) return false;
    this.clip = Object.assign(this.copyOf(roots), { objs });
    const n = objs.length + roots.length;
    UI.toast(n === 1 ? `Copied ${objs.length ? objs[0].n || objs[0].c : sduNameOf(this.view.get(roots[0]))}.` : `Copied ${n} things.`);
    return true;
  },
  /** is the object at o ({ id, path }) a part of its Rig's body */
  isLimb(o) { return o.path.length === 1 && !!Inst.limb(this.view.get(o.id), o.path); },
  /** copies of the objects at T ([{ id, path }]), out of what they're in. A part of a Rig's body goes by its name there; here it has an id of its own, and
      what said it, in those copied, says the copy: a copied LeftHand's LeftWrist holds that one, as Roblox's does */
  taken(T) {
    const own = new Map();          // (a Rig's id: its parts among these, name to new id)
    for (const o of T) if (this.isLimb(o)) { if (!own.has(o.id)) own.set(o.id, new Map()); own.get(o.id).set(o.path[0], sdNewId()); }
    return T.map(o => {
      const k = JSON.parse(JSON.stringify(Inst.find(this.view.get(o.id), o.path).kid)), m = own.get(o.id);
      if (m) { if (this.isLimb(o)) k.i = m.get(k.i); instRefs([k], m, true); }
      return this.refsTo([k], o.id, null)[0];
    });
  },
  /** these (and what's in the Models and Folders among them): { roots: their ids, list: [[id, value]] } */
  copyOf(roots) {
    const list = this.under(roots, true).map(id => { const v = this.view.get(id); return [id, sdIsPart(v) ? v.slice() : Object.assign({}, v)]; });
    return { roots: roots.slice(), list };
  },
  /** paste: the copies where they were (dup: in the same Model or Folder, as Roblox's Duplicate) or moved over to what the
      screen's middle looks at (in the Workspace). into: a Model's or a Folder's id, the copies in it where they were copied
      (Roblox Studio's Paste Into), or { id, path }, a part, a GUI or a service for the objects copied. The objects go in
      what's selected (several parts: in each of them). Parts and objects alike in one edit: one Undo */
  paste(dup, into) {
    const gid = typeof into === 'string' && sdHasItems(this.view.get(into)) ? into : null, at = into && typeof into === 'object' ? into : null;
    const c = dup ? Object.assign(this.copyOf(this.objNow() ? [] : this.roots()), { objs: [] }) : this.clip;
    if (!c) { UI.toast('Nothing\'s been copied yet.'); return; }
    const vals = new Map(), got = [], cur = id => vals.get(id) || this.view.get(id);
    let full = 0, no = '';
    const out3 = [], roots3 = [];          // (parts copied out of a ViewportFrame, pasted in the Workspace)
    const add = (t, o) => {
      const n = Inst.withAdded(cur(t.id), t.path, dup ? o : this.refsTo([JSON.parse(JSON.stringify(o))], null, t.id)[0]), p = t.path.concat(o.i);
      if (!n) full++;
      else if (!Inst.find(n, p)) no = `A Rig has one ${o.n || o.c}, and this one has it already.`;          // (its Humanoid, its Animator, its Body Colors)
      else { vals.set(t.id, n); got.push({ id: t.id, path: p }); }
    };
    if (dup) {
      const T = this.objTops(), A = T.filter(x => !this.isLimb(x)), N = instFreshAll(A.map(x => Inst.find(this.view.get(x.id), x.path).kid)), L = T.filter(x => this.isLimb(x)), C = this.taken(L);
      A.forEach((x, i) => add({ id: x.id, path: x.path.slice(0, -1) }, N[i]));
      // (a part of a Rig's body: a part like it, in that Rig, as Roblox's is in the same Model)
      for (const id of new Set(L.map(x => x.id))) { const r = View3D.toItems(C.filter((o, i) => L[i].id === id), id, () => true); for (const [i, v] of r.list) vals.set(i, v); roots3.push(...r.roots); }
    } else {
      const O = c.objs || [], H = O.map(o => this.objHomes(o.c, at)), N = [];          // (N: one set of copies for each part they go in)
      O.forEach((o, i) => H[i].forEach((t, j) => { if (t.no && V3_KINDS.includes(o.c)) out3.push(o); else if (t.no) no = t.no; else add(t, (N[j] || (N[j] = instFreshAll(O)))[i]); }));
    }
    if (out3.length) { const r = View3D.toItems(out3, gid || null, () => true); for (const [id, v] of r.list) vals.set(id, v); roots3.push(...r.roots); }
    // (parts, Models, Cameras pasted with a ViewportFrame selected: in it)
    const h3 = dup || !c.list.length ? null : this.home3d(at);
    let P = { ch: [], roots: [] };
    if (h3 && !gid) {
      const items = new Map(c.list), cm = new Map(), objs = [];
      for (const [id, v] of c.list) { const p = sdParent(v); if (p && items.has(p)) { if (!cm.has(p)) cm.set(p, []); cm.get(p).push(id); } }
      for (const id of c.roots) { const o = View3D.toObj(id, items, cm); if (o) objs.push(o); else no = V3_NO; }
      const w = objs.length ? this.with3d(cur(h3.id), h3.path, instFreshAll(objs)) : null;
      if (w) { vals.set(h3.id, w.v); for (const p of w.paths) got.push({ id: h3.id, path: p }); } else if (objs.length) full++;
    } else if (c.list.length) P = this.pasted(c, dup, gid);
    for (const [id, v] of P.ch) vals.set(id, v);
    P.roots.push(...roots3);
    if (full) UI.toast(`That's full: ${INST_MAX} objects in one thing, ${INST_ALL} in a part (or a service) at most.`); else if (no) UI.toast(no);
    if (!vals.size) { if (full || no) Sfx.play('empty', 0.5); return; }
    this.put([...vals]);
    if (gid) StudioUI.openTo(gid);
    if (got.length) this.selectObjs(got, P.roots); else this.select(P.roots);
    if (P.roots.length && this.tool === 'select') this.setTool('move');
    if (got.length) StudioUI.out(`${dup ? 'Duplicated' : 'Pasted'} ${got.length === 1 ? Inst.find(this.view.get(got[0].id), got[0].path).kid.c : got.length + ' objects'}.`);
    Sfx.play('equip', 0.45);
  },
  /** where an object of class c that's pasted goes: at (Paste Into), else in what's selected (objTarget); several parts selected:
      in each of them, as Roblox Studio's */
  objHomes(c, at) {
    if (at) return [this.objTarget(c, at)];
    const P = this.objNow() ? [] : this.sel.filter(id => sdIsPart(this.view.get(id)));
    if (P.length < 2) return [this.objTarget(c)];
    const all = P.map(id => this.objTarget(c, { id, path: [] })), ok = new Map(all.filter(t => !t.no).map(t => [t.id + '|' + t.path.join('/'), t]));
    return ok.size ? [...ok.values()] : all.slice(0, 1);
  },
  /** the copies of c's parts, Models, rigs and starts as changes: { ch: [[id, value]], roots: the copied things' new ids } */
  pasted(c, dup, into) {
    const vals = new Map(c.list), leaf = c.list.filter(([, v]) => !sdIsGroup(v)).map(([id]) => id);
    let off = new THREE.Vector3();
    if (!dup && !into) {
      const bx = this.boxOf(leaf, vals), { p } = this.aimPoint();
      if (bx) { off = p.clone().sub(bx.c); off.y = p.y - bx.lo.y; const s = this.snap || 0.5; off.x = Math.round(off.x / s) * s; off.z = Math.round(off.z / s) * s; }
    }
    // (new ids for all, what's in a copied Model in its copy; the copied things themselves where they were (dup) or in the Workspace)
    const ids = new Map(c.list.map(([id]) => [id, sdNewId()])), top = new Set(c.roots);
    // (a QueueScreen's copy has a ScreenId of its own; a QueuePad copied with the screen it's linked to: linked to its copy)
    const qmap = new Map(), taken = new Set();
    for (const [, v] of c.list) if (sdIsPart(v) && sdProps(v).cn === 'QueueScreen' && sdProps(v).qi && !qmap.has(sdProps(v).qi)) { const n = this.freeScreenId(taken); taken.add(n); qmap.set(sdProps(v).qi, n); }
    const ch = c.list.map(([old, v]) => {
      let n;
      if (sdIsPart(v)) {
        n = v.slice(); n[0] = sdR(n[0] + off.x); n[1] = sdR(n[1] + off.y); n[2] = sdR(n[2] + off.z);
        const pr = sdProps(v);
        if (pr.cn === 'QueueScreen' && qmap.has(pr.qi)) n = sdWithProps(n, { qi: qmap.get(pr.qi) });
        else if (pr.cn === 'QueuePad' && qmap.has(pr.qs)) n = sdWithProps(n, { qs: qmap.get(pr.qs) });
        // (a weld copied with its parts holds the copies; one whose other part wasn't copied: none there, as Roblox Studio's)
        if (Welds.of(v).length) n = sdWithProps(n, { k: instRefs(JSON.parse(JSON.stringify(pr.k)), ids) });
      }
      else if (sdIsSpot(v)) n = Object.assign({}, v, { x: sdR(v.x + off.x), y: sdR(v.y + off.y), z: sdR(v.z + off.z) }, v.k ? { k: instRefs(JSON.parse(JSON.stringify(v.k)), ids) } : null);          // (a weld in a Rig's hand: the copies too)
      else { n = Object.assign({}, v); if (n.pp) { if (ids.has(n.pp)) n.pp = ids.get(n.pp); else delete n.pp; } }          // (a Model's PrimaryPart: its copy)
      const p = sdParent(v);
      if (top.has(old)) { const keep = dup && p && sdHasItems(this.view.get(p)); n = sdWithParent(n, into || (keep ? p : null)); }
      else if (p) n = sdWithParent(n, ids.get(p) || null);
      return [ids.get(old), n];
    });
    return { ch, roots: c.roots.map(id => ids.get(id)) };
  },
  /** the Explorer's Select Children: what's straight in the Models and Folders selected (a part's objects: its first) */
  selectChildren() {
    const C = this.childMap(), out = [];
    if (!this.objNow()) for (const id of this.sel) if (sdHasItems(this.view.get(id))) out.push(...(C.get(id) || []));
    const inG = this.objNow() ? [] : [].concat(...this.sel.filter(id => sdHasItems(this.view.get(id))).map(id => Inst.kids(this.view.get(id)).map(k => ({ id, path: [k.i] }))));
    if (out.length) { if (inG.length) this.selectObjs(inG, out); else this.select(out); return; }
    // (what's in the objects selected, or in the parts: all of it, one level down)
    const from = this.objNow() ? this.objList() : this.sel.map(id => ({ id, path: [] })), got = [];
    for (const o of from) {
      const v = this.view.get(o.id), f = o.path.length ? Inst.find(v, o.path) : null;
      for (const k of f ? f.kid.k || [] : sdHolds(v) ? Inst.kids(v) : []) got.push({ id: o.id, path: o.path.concat(k.i) });
    }
    if (got.length) this.selectObjs(got); else UI.toast('There\'s nothing in it.');
  },
  del() {
    const ob = this.objNow(), all = this.objTops(), tops = all.filter(o => !this.stays(o)), its = ob ? [] : this.under(this.sel, true), roots = ob ? [] : this.roots(), n = tops.length + roots.length;
    if (all.length > tops.length) { UI.toast('A Rig needs its HumanoidRootPart and its Humanoid: they stay in it. (To delete the Rig, select it.)'); if (!n) { Sfx.play('empty', 0.5); return; } }
    if (!n) { if (this.sel.length) { UI.toast(`${sdSvcName(this.view.get(this.sel[0]))} is a service: it can't be deleted (what's in it can).`); Sfx.play('empty', 0.5); } return; }
    const name = n > 1 ? n : tops.length ? (k => k.n || k.c)(Inst.find(this.view.get(tops[0].id), tops[0].path).kid) : sduNameOf(this.view.get(roots[0])), vals = new Map();
    for (const o of tops) vals.set(o.id, Inst.withKid(vals.get(o.id) || this.view.get(o.id), o.path, () => null));
    this.put([...vals].concat(its.map(id => [id, null])));          // (a Model, a Folder: all that's in it too)
    // (nothing selected after, as Roblox's: Delete again doesn't take an object's part too)
    this.obj = null; this.objs = []; this.sel = [];
    Net.send({ t: 'sd_sel', s: [] });
    Sfx.play('click', 0.5);
    StudioUI.render();
    StudioUI.flash(`Deleted ${name}.`);
  },
  /** F: the camera to what's selected */
  focus() {
    const at = this.attSel(), ob = this.objNow(), limb = ob && Inst.limb(ob.v, this.obj.path) ? this.bounds(this.limbOf(ob.v, this.obj.path[0])) : null;
    const bx = at ? { c: at.pos, lo: at.pos, hi: at.pos } : limb ? { c: limb[0].clone().add(limb[1]).multiplyScalar(0.5), lo: limb[0], hi: limb[1] } : this.boxOf(this.leaves());
    if (!bx) return;
    const R = Math.max(3, bx.hi.distanceTo(bx.lo)) * 0.9 + 4, c = this.cam;
    const f = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    c.x = bx.c.x - f.x * R; c.y = bx.c.y - f.y * R; c.z = bx.c.z - f.z * R;
  },
  /** a change from the Properties panel to everything selected: fn(value) -> its new value (or the same) */
  edit(fn, deep) {
    const ch = [];
    // (deep: the parts in a Model or a Folder too: its Color, its Material, Lock, as Roblox Studio's buttons do)
    for (const id of deep ? this.under(this.sel, true) : this.sel) {
      const v = this.view.get(id);
      if (!v || sdIsGroup(v)) continue;          // (a Model's or a Folder's own: renameGroup, scaleGroup, moveGroup)
      const n = fn(sdIsPart(v) ? v.slice() : Object.assign({}, v));
      if (n && JSON.stringify(n) !== JSON.stringify(v)) ch.push([id, n]);
    }
    if (ch.length) this.put(ch.concat(this.carried(ch)));
  },

  // ---------------------------------------------------------------- objects in a part (instances.js; their ask, 2026-12-18:
  // "add BillboardGui and SurfaceGui or like proximityprompt and any other like roblox studio"). One is selected in the
  // Explorer: its part with it (so F looks at it, and the others see what you're on); Properties shows the object's
  /** an object selected: in item id (a part, or the StarterGui), path its id and those it's in, outermost first */
  selectObj(id, path) {
    const v = this.view.get(id);
    if (!sdHolds(v)) return;
    this.select([id], false, { id, path });
  },
  /** several objects selected (their ask, 2026-12-22: "the texture or proximityprompt or decal or other things should also be
      able to box select in the explorer like other parts"): list [{ id, path }], the first the one Properties shows; items:
      parts (Models, rigs...) selected with them (then they're what Properties shows). add: to what's selected already */
  selectObjs(list, items, add) {
    const key = o => o.id + '|' + o.path.join('/'), seen = new Set(), all = [];
    for (const o of (add ? this.objList() : []).concat(list)) {
      const v = this.view.get(o.id);
      if (seen.has(key(o)) || !sdHolds(v) || !Inst.find(v, o.path)) continue;
      seen.add(key(o)); all.push({ id: o.id, path: o.path.slice() });
    }
    const its = [...new Set((add && !this.objNow() ? this.sel : []).concat(items || []))].filter(id => this.view.has(id));          // (with an object selected, sel's its part, not one that's selected)
    if (its.length) this.select(its);
    else if (all.length) this.select([all[0].id], false, all[0]);
    else { this.select([]); return; }
    this.objs = its.length ? all : all.slice(1);
    StudioUI.render(true);
  },
  /** Ctrl+click on a row: an item (no path), or an object in it, added to what's selected or taken off, parts and objects alike */
  toggle(id, path) {
    if (!path) { this.select([id], true); return; }
    const list = this.objList(), its = this.objNow() ? [] : this.sel.slice(), i = list.findIndex(o => o.id === id && o.path.join('/') === path.join('/'));
    if (i >= 0) list.splice(i, 1); else list.push({ id, path });
    this.selectObjs(list, its);
  },
  /** the objects selected, but not those in another one that is (or in a part that's selected whole): what Copy, Delete, a drag
      take, the rest going with them */
  objTops() {
    const list = this.objList(), key = (id, p) => id + '|' + p.join('/'), has = new Set(list.map(o => key(o.id, o.path))), whole = new Set(this.obj ? [] : this.under(this.sel, true));
    return list.filter(o => !whole.has(o.id) && !o.path.some((x, d) => d > 0 && has.has(key(o.id, o.path.slice(0, d)))));
  },
  /** can the object o ({ id, path }) be moved into what's at to ({ id, path: [] the part or the service itself })? Where its class
      goes (instances.js's in), not in itself or what's in it, nor where it is already */
  fits(o, to) {
    const v = this.view.get(to.id), f = Inst.find(this.view.get(o.id), o.path), t = to.path.length ? Inst.find(v, to.path) : null;
    if (!f || !sdHolds(v) || (to.path.length && !t) || this.stays(o)) return false;
    if (!INST_SCHEMA[f.kid.c].in.includes(t ? t.kid.c : Inst.rootOf(v))) return false;
    if (o.id !== to.id) return true;
    const a = o.path.join('/') + '/', b = to.path.join('/') + '/';
    return !b.startsWith(a) && o.path.slice(0, -1).join('/') !== to.path.join('/');
  },
  /** the Explorer's drag (their ask, 2026-12-22: "drag to move"): objects moved into another part, GUI, Attachment or service, as
      they are; one edit, selected there after */
  moveObjs(list, to) {
    const vals = new Map(), cur = id => vals.get(id) || this.view.get(id), got = [];
    let full = 0;
    for (const o of list) {
      if (!this.fits(o, to)) continue;
      const f = Inst.find(cur(o.id), o.path), t = to.path.length ? Inst.find(cur(to.id), to.path) : null;
      if (!f || (to.path.length && !t)) continue;
      // (a copy of its part has the same ids in it: a new one if there's one like it there)
      const near = t ? t.kid.k || [] : Inst.kids(cur(to.id)), kid = this.refsTo([near.some(x => x.i === f.kid.i) || RIG_OWN.has(f.kid.i) ? instFresh(f.kid) : JSON.parse(JSON.stringify(f.kid))], o.id, to.id)[0];
      const out = Inst.withKid(cur(o.id), o.path, () => null), n = Inst.withAdded(o.id === to.id ? out : cur(to.id), to.path, kid);
      if (!n) { full++; continue; }
      vals.set(o.id, out); vals.set(to.id, n);
      got.push({ id: to.id, path: to.path.concat(kid.i) });
    }
    if (full) UI.toast(`That's full: ${INST_MAX} objects in one thing, ${INST_ALL} in a part (or a service) at most.`);
    if (!got.length) return;
    this.put([...vals]);
    this.selectObjs(got);
    const v = this.view.get(to.id), t = to.path.length ? Inst.find(v, to.path) : null;
    StudioUI.out(`Moved ${got.length === 1 ? Inst.find(v, got[0].path).kid.c : got.length + ' objects'} into ${t ? t.kid.n || t.kid.c : sduNameOf(v)}.`);
    Sfx.play('click', 0.4);
  },
  // ---------------------------------------------------------------- the 3D in a ViewportFrame (their ask, 2026-12-22: view3d.js)
  is3d(o) { const f = Inst.find(this.view.get(o.id), o.path); return !!f && V3_KINDS.includes(f.kid.c) && !this.stays(o); },
  /** where parts pasted go if a ViewportFrame's selected, or something in one (at: Paste Into's), or a storage (ReplicatedStorage,
      ServerStorage...: their ask, 2026-12-22), or a Folder or a Model in it: { id, path } of it; null: not in one */
  home3d(at) {
    const t = at && at.path ? at : at ? null : this.objNow() ? this.obj : this.sel.length === 1 ? { id: this.sel[0], path: [] } : null, v = t && this.view.get(t.id), can = INST_SCHEMA.Part.in;
    if (!sdHolds(v)) return null;
    const f = t.path.length ? Inst.find(v, t.path) : null;
    if (f) for (let d = f.chain.length; d > 0; d--) if (can.includes(f.chain[d - 1].c)) return { id: t.id, path: t.path.slice(0, d) };
    return sdIsSvc(v) && can.includes(v.u) ? { id: t.id, path: [] } : null;
  },
  /** can the items ids go in what's at to: '' or why not */
  no3d(ids, to) {
    const v = this.view.get(to.id), f = to.path.length ? Inst.find(v, to.path) : null;
    if (!INST_SCHEMA.Part.in.includes(f ? f.kid.c : sdIsSvc(v) ? v.u : '')) return 'Parts and Models go in the Workspace, in ReplicatedStorage or ServerStorage, or in a ViewportFrame.';
    const all = this.under(ids, true);
    if (!all.length || all.includes(to.id)) return 'It\'s in that part itself.';
    return all.every(id => View3D.can(this.view.get(id))) ? '' : V3_NO;
  },
  /** item v (a copy) with objs in what's at path, a ViewportFrame or what's in one, or a storage (none: v itself): { v, paths }; null: full. One with no Camera to be
      seen by gets one: the first in it, else a new one that has all of it in its picture */
  with3d(v, path, objs) {
    const paths = [];
    let n = v;
    for (const o of objs) {
      const k = (path.length ? Inst.find(n, path).kid.k || [] : Inst.kids(n)).some(x => x.i === o.i) ? instFresh(o) : o;
      n = Inst.withAdded(n, path, k);
      if (!n) return null;
      paths.push(path.concat(k.i));
    }
    const f = path.length ? Inst.find(n, path) : null, d = f ? f.chain.findIndex(k => k.c === 'ViewportFrame') : -1;
    if (d >= 0 && !View3D.camOf(instFull(f.chain[d]))) {
      const vp = path.slice(0, d + 1), F = f.chain[d], have = View3D.cams(F.k, [])[0], fit = have ? null : View3D.fit(F.k, this.aspOf(v, vp));
      if (have) n = Inst.withKid(n, vp, k => Object.assign(k, { cam: have.i }));
      else if (fit) {
        const c = Object.assign(Inst.make('Camera'), fit);
        n = Inst.withKid(n, vp, k => Object.assign(k, { cam: c.i, k: (k.k || []).concat(c) }));
        StudioUI.out(`${F.n || 'The ViewportFrame'} had no CurrentCamera: a Camera that sees all of it is in it now.`);
      }
    }
    return { v: n, paths };
  },
  /** how wide a ViewportFrame is to its height (path: where it is in item v) */
  aspOf(v, path) { const i = Inst.info(v, path), r = i && i.r; return r && r.w > 0 && r.h > 0 ? r.w / r.h : 1; },
  /** the Explorer's drag: parts, Models, Folders and Cameras of the Workspace into a ViewportFrame (or what's in one), or a storage,
      out of the Workspace; one edit, selected there */
  into3d(ids, to) {
    const roots = this.roots(ids), no = this.no3d(roots, to);
    if (no) { UI.toast(no); Sfx.play('empty', 0.5); return; }
    const cm = this.childMap(), gone = this.under(roots, true), n = this.with3d(this.view.get(to.id), to.path, roots.map(id => View3D.toObj(id, this.view, cm)));
    if (!n) { UI.toast(`That's full: ${INST_ALL} objects in a part (or a service) at most.`); Sfx.play('empty', 0.5); return; }
    this.put([...this.freed(roots, null), ...gone.map(id => [id, null]), [to.id, n.v]]);
    this.selectObjs(n.paths.map(path => ({ id: to.id, path })));
    StudioUI.openTo(to.id, to.path);
    const f = to.path.length ? Inst.find(this.view.get(to.id), to.path) : null, shown = f && f.chain.some(k => k.c === 'ViewportFrame');
    StudioUI.out(`Moved ${roots.length === 1 ? 'it' : roots.length + ' things'} into ${f ? f.kid.n || f.kid.c : sduNameOf(this.view.get(to.id))}: ${shown ? 'drawn there now, not in the Workspace' : 'out of the Workspace; a script can put a copy of it there (Clone)'}.`);
    Sfx.play('click', 0.4);
  },
  /** what's in a ViewportFrame (list [{ id, path }]) back in the Workspace, or in the Model or Folder pid */
  out3d(list, pid) {
    const vals = new Map(), cur = id => (vals.has(id) ? vals.get(id) : this.view.get(id)), go = [];
    for (const o of list) {
      const f = Inst.find(cur(o.id), o.path);
      if (!f || !V3_KINDS.includes(f.kid.c) || this.stays(o) || (o.id === pid && Inst.std(this.view.get(o.id), o.path))) continue;          // (a part of a Rig's body: out of it, a part of the map's by itself. Dropped on its own Rig: it's in it)
      go.push(o);
      vals.set(o.id, Inst.withKid(cur(o.id), o.path, () => null));
    }
    if (!go.length) return;
    const r = View3D.toItems(this.taken(go), pid, id => this.view.has(id)), roots = r.roots;
    for (const [id, v] of r.list) vals.set(id, v);
    this.put([...vals]);
    if (pid) StudioUI.openTo(pid);
    this.select(roots);
    Sfx.play('click', 0.4);
  },
  /** the ViewportFrame selected, or the one the selected Camera is in: its Camera put where all that's in it shows (Fit) */
  fit3d() {
    const ob = this.objNow(), d = ob ? ob.chain.findIndex(k => k.c === 'ViewportFrame') : -1;
    if (d < 0) return;
    const path = this.obj.path.slice(0, d + 1), F = ob.chain[d], c = View3D.fit(F.k, this.aspOf(ob.v, path));
    if (!c) { UI.toast('There are no parts in it yet: drag some onto it in the Explorer.'); Sfx.play('empty', 0.5); return; }
    const its = ob.kid.c === 'Camera' ? ob.kid : View3D.cams(F.k, []).find(k => k.i === F.cam);
    const set = list => (list || []).map(k => (its && k.i === its.i ? Object.assign({}, k, c) : k.k ? Object.assign({}, k, { k: set(k.k) }) : k));
    this.put([[this.obj.id, Inst.withKid(ob.v, path, k => {
      if (its) { k.k = set(k.k); if (!View3D.camOf(instFull(k))) k.cam = its.i; }
      else { const n = Object.assign(Inst.make('Camera'), c); k.k = (k.k || []).concat(n); k.cam = n.i; }
      return k;
    })]]);
    StudioUI.renderProps(true);
  },
  /** every object selected (the one Properties shows first), each still there */
  objList() {
    const out = [], ob = this.objNow();
    if (ob) out.push({ id: this.obj.id, path: this.obj.path.slice() });
    for (const o of this.objs || []) { const v = this.view.get(o.id); if (sdHolds(v) && Inst.find(v, o.path)) out.push(o); }
    return out;
  },
  /** the object selected now: { kid, gui (what it's in, or null), chain, v (its part, or the StarterGui) }; null when none is
      (or it's gone: someone else took it out, or its part) */
  objNow() {
    const o = this.obj;
    if (!o) return null;
    const v = this.view.get(o.id), f = sdHolds(v) ? Inst.find(v, o.path) : null;
    if (!f || this.sel.length !== 1 || this.sel[0] !== o.id) { this.obj = null; return null; }
    return Object.assign({ v }, f);
  },
  /** a change to the selected object (or the selected service): fn(its copy) -> it changed */
  editObj(fn) {
    const S = this.svcNow();
    if (S) {
      const n = INST_K.svc(fn(Object.assign(JSON.parse(JSON.stringify(S.v)), { c: S.kid.c })) || S.v, true);
      if (n && JSON.stringify(n) !== JSON.stringify(S.v)) this.put([[S.id, n]]);
      return;
    }
    const o = this.obj, v = o && this.view.get(o.id);
    if (!sdHolds(v)) return;
    // (several selected: the change to each of them that's the same class as the one shown, as Roblox Studio's Properties)
    const f0 = Inst.find(v, o.path), c = f0 && f0.kid.c, vals = new Map();
    for (const x of this.objList()) {
      const cur = vals.get(x.id) || this.view.get(x.id), f = Inst.find(cur, x.path);
      if (!f || f.kid.c !== c) continue;
      vals.set(x.id, Inst.withKid(cur, x.path, k => fn(k) || k));
    }
    if (!vals.size) vals.set(o.id, Inst.withKid(v, o.path, k => fn(k) || k));
    const ch = [...vals].filter(([id, n]) => JSON.stringify(n) !== JSON.stringify(this.view.get(id)));
    if (ch.length) this.put(ch.concat(this.carried(ch)));
  },
  /** where an object of class c goes, from what's selected (at: the Explorer's +, { id, path }): { id, path (what it goes in:
      none, the part or the service itself), name }, or { no: why it can't }. As Roblox Studio's Insert Object: into what's
      selected if it can hold it, else what that's in, and so on out; else into the service it goes in (INST_HOME: a ScreenGui, the
      StarterGui; a Sky, Lighting; a Script, ServerScriptService) */
  objTarget(c, at) {
    const S = INST_SCHEMA[c];
    if (!S) return { no: 'No such object.' };
    const t = at || (this.obj ? { id: this.obj.id, path: this.obj.path } : this.sel.length ? { id: this.sel.find(id => sdHolds(this.view.get(id))), path: [] } : null);
    const v = t && t.id && this.view.get(t.id), home = INST_HOME[c], hs = home && this.svc(home), none = { id: hs && hs[0], path: [], name: INST_K.svcs[home] };
    const root = sdHolds(v) ? Inst.rootOf(v) : '', rootName = sdIsPart(v) ? v[10] || 'the part' : v ? sduNameOf(v) : '';
    // (a ScreenGui with a part or a Model selected: the StarterGui all the same, as Roblox Studio's)
    if (hs && (!root || (c === 'ScreenGui' && !at && (root === 'part' || root === 'grp' || root === 'rig')))) return none;
    const f = root && t.path && t.path.length ? Inst.find(v, t.path) : null;
    if (f) for (let d = f.chain.length; d > 0; d--) { const o = f.chain[d - 1]; if (S.in.includes(o.c)) return { id: t.id, path: t.path.slice(0, d), name: o.n || o.c }; }
    if (root && S.in.includes(root)) return { id: t.id, path: [], name: rootName };
    if (S.t === 'rig') return { no: c === 'Animator' ? 'An Animator goes in a Rig\'s Humanoid: select that first.' : `A ${c} goes in a Rig: insert one first (Part, Rig Builder). It has its own already.` };
    if (S.t === '3d') return { no: c === 'WorldModel' ? 'Select a ViewportFrame first: a WorldModel goes in one.' : `A ${c} goes in the Workspace, in ReplicatedStorage or ServerStorage, or in a ViewportFrame.` };
    // (a GUI object or a UI modifier with its part (the StarterGui) selected: in its first GUI)
    const first = root && (S.t === 'obj' || S.t === 'mod') ? Inst.kids(v).find(k => S.in.includes(k.c)) : null;
    if (first) return { id: t.id, path: [first.i], name: first.n || first.c };
    if (hs) return none;
    if (!sdIsPart(v) && !sdIsSvc(v)) {
      return { no: S.t === 'part' || S.t === 'weld' || S.t === 'gui' ? `Select a part first: a ${c} goes in a part.`
        : `Select a part with a SurfaceGui or a BillboardGui (or a ScreenGui in the StarterGui) first: a ${c} goes in one.` };
    }
    return { no: sdIsPart(v) ? `A ${c} goes in a SurfaceGui or a BillboardGui, or in a GUI object in one: insert one in ${rootName} first.`
      : `A ${c} goes in a ScreenGui (or a GUI object in one): insert a ScreenGui in the StarterGui first.` };
  },
  /** a new object of class c (at: where, from the Explorer's +; else what's selected), selected */
  insertObj(c, at) {
    const t = this.objTarget(c, at);
    // (a Part, a Camera, a Model with nothing selected that holds one: in the Workspace)
    if (t.no && V3_IN[c]) { this.insert(V3_IN[c]); return; }
    if (t.no) { UI.toast(t.no); Sfx.play('empty', 0.5); return; }
    const v = t.id ? this.view.get(t.id) : null, screen = sdIsSvc(v) && v.u === 'sgui';
    // (a body's Humanoid, Animator, Body Colors: one of each. One that was taken out is back)
    if (INST_SCHEMA[c].t === 'rig' && (t.path.length ? Inst.find(v, t.path).kid.k || [] : Inst.kids(v)).some(k => k.c === c)) { UI.toast(`${t.name} has its ${c} already.`); Sfx.play('empty', 0.5); return; }
    if (V3_KINDS.includes(c)) {
      // (in a ViewportFrame: a new Camera sees all that's in it)
      const f = t.path.length ? Inst.find(v, t.path) : null, d = f ? f.chain.findIndex(k => k.c === 'ViewportFrame') : -1, o = Object.assign(Inst.make(c), (c === 'Camera' && d >= 0 && View3D.fit(f.chain[d].k, this.aspOf(v, t.path.slice(0, d + 1)))) || {}), n = this.with3d(v, t.path, [o]);
      if (!n) { UI.toast(`That's full: ${INST_ALL} objects in a part (or a service) at most.`); Sfx.play('empty', 0.5); return; }
      this.put([[t.id, n.v]]);
      this.selectObj(t.id, n.paths[0]);
      StudioUI.out(`Inserted a ${c} in ${t.name}.`);
      Sfx.play('equip', 0.45);
      return;
    }
    const o = Inst.make(c, sdIsPart(v) ? v : t.path.length === 1 ? this.limbOf(v, t.path[0]) : null, screen);
    if (SC_NEW[c]) o.src = SC_NEW[c];
    if (INST_SCHEMA[c].t === 'rig') o.i = c;
    // (a new Attachment that goes by the world: where the screen's middle looks, two studs off what's there, as a new part is; else in the
    // middle of what it goes by)
    if (c === 'Attachment') {
      const b = this.itemAt(t.id), f = t.path.length ? Inst.find(v, t.path) : null;
      if (b && b.world && !(f && f.chain.some(k => k.c === 'Attachment'))) { const { p, n } = this.aimPoint(), s = this.snap || 0.5; o.pos = [p.x + n.x, p.y + n.y, p.z + n.z].map(x => sdR(Math.round(x / s) * s)); }
    }
    this.putObj(t, o, `Inserted ${/^[AEIOU]/.test(c) ? 'an' : 'a'} ${c} in ${t.name}.`);
    // (a new script: open, to write in, as Roblox Studio's)
    if (INST_SCRIPTS.includes(c) && this.objNow()) SdCode.open(this.obj.id, this.obj.path);
  },
  /** o (a copy, given new ids) into t (objTarget's), selected */
  putObj(t, o, said) {
    const v = this.view.get(t.id), n = Inst.withAdded(v, t.path, o);
    if (!n) { UI.toast(`That's full: ${INST_MAX} objects in one thing, ${INST_ALL} in a part (or the StarterGui) at most.`); Sfx.play('empty', 0.5); return; }
    this.put([[t.id, n]]);
    this.selectObj(t.id, t.path.concat(o.i));
    StudioUI.out(said);
    Sfx.play('equip', 0.45);
  },
  /** the UI button's (Roblox Studio's Home, UI): a GUI object into what's selected if it can hold it, else in a new ScreenGui
      in the StarterGui (as Roblox's makes one); anything else as Insert Object */
  insertUi(c) {
    const S = INST_SCHEMA[c], t = this.objTarget(c);
    if (!t.no || !S || S.t !== 'obj') { this.insertObj(c); return; }
    const sg = Inst.make('ScreenGui', null, true), o = Inst.make(c, null, true);
    sg.k = [o];
    const g = this.svc('sgui'), n = Inst.withAdded(g[1], [], sg);
    if (!n) { UI.toast(`That's full: ${INST_MAX} objects in one thing, ${INST_ALL} in the StarterGui at most.`); Sfx.play('empty', 0.5); return; }
    this.put([[g[0], n]]);
    this.selectObj(g[0], [sg.i, o.i]);
    StudioUI.out(`Inserted a ${c} in a new ScreenGui in the StarterGui (on every player's screen).`);
    Sfx.play('equip', 0.45);
  },
  /** the Explorer's Show Orientation (their ask, 2026-12-21): these parts' Front and Up shown, or not */
  toggleOri(ids) {
    const parts = ids.filter(id => sdIsPart(this.view.get(id)));
    if (!parts.length) { UI.toast('Show Orientation is for parts.'); return; }
    const on = !parts.every(id => this.showOri.has(id));
    for (const id of parts) { if (on) this.showOri.add(id); else this.showOri.delete(id); }
    this.ovDirty = true;
    StudioUI.out(on ? 'Showing orientation: the blue F is its Front (LookVector, -Z), the green cone its Up.' : 'Orientation hidden.');
  },

  // ---------------------------------------------------------------- the map's history: back to the game's own
  /** the map put back to the game's own it was made from (their ask, 2026-12-21: "restore the original to the map
      studio"): as the game has it now (its maps folder's, if it's there: mapstore.js files) */
  restoreOrig() {
    const b = this.base && MapStore.built[this.base];
    if (!b) { UI.toast('This map wasn\'t made from one of the game\'s own maps.'); Sfx.play('empty', 0.5); return; }
    StudioUI.ask(`Put this map back to the game's own ${b.name}? Everyone editing sees it at once. The map as it is now stays in the history, to restore again.`, 'Restore Original', () => {
      Net.send({ t: 'sd_orig', init: this.initFrom(b) });
      StudioUI.flash('Restoring the original…');
    });
  },

  // ---------------------------------------------------------------- Export (their ask, 2026-12-21: "the map be able to be export
  // and then save into original in the Web Rivals folder and update the game's map")
  /** the map saved as a file in the game's own folder (game/maps/<id>.json): the game plays it as its own from then on
      (server.js MAP_FILES, mapstore.js files). download: as a download instead (a browser that can't write to a folder) */
  async exportMap(download) {
    this.expDir = null;
    if (!download && typeof showDirectoryPicker === 'function') {
      try { this.expDir = await this.mapsDir(); }
      catch (e) { if (e && e.name === 'AbortError') return; UI.toast(e && e.message ? e.message : 'Couldn\'t open that folder.'); return; }
    }
    if (!this.on) return;
    World.setBoxes(this.def().boxes, false);
    Net.send({ t: 'sd_export', wp: this.waypoints() });
    this.dirty = true;
    StudioUI.flash('Exporting…');
  },
  /** the game's maps folder (game/maps), to write into: the one picked before (kept in this browser), or picked now (the
      Web Rivals folder, its game folder, or game/maps itself) */
  async mapsDir() {
    const h = await sdIdb('get', 'mapsdir');
    if (h && h.queryPermission) {
      let p = await h.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted') { try { p = await h.requestPermission({ mode: 'readwrite' }); } catch (e) { p = 'denied'; } }
      if (p === 'granted') return h;
    }
    StudioUI.flash('Pick your Web Rivals folder (the one with server.js and the game folder in it).');
    const pick = await showDirectoryPicker({ id: 'webrivals', mode: 'readwrite' });
    const names = new Set();
    for await (const k of pick.keys()) names.add(k);
    let maps = null;
    if (names.has('game') && names.has('server.js')) maps = await (await pick.getDirectoryHandle('game')).getDirectoryHandle('maps', { create: true });
    else if (names.has('maps.js') && names.has('studio.js')) maps = await pick.getDirectoryHandle('maps', { create: true });
    else if (pick.name === 'maps') maps = pick;
    if (!maps) throw new Error('That isn\'t the Web Rivals folder: pick the folder with server.js and the game folder in it.');
    await sdIdb('put', 'mapsdir', maps);
    return maps;
  },
  /** the server's map file came (sd_export): written into the folder, or downloaded */
  async onExport(m) {
    if (!this.on || !m.file) return;
    const name = m.id + '.json', text = sdMapFile(m.file), dir = this.expDir;
    this.expDir = null;
    if (dir) {
      try {
        const fh = await dir.getFileHandle(name, { create: true }), w = await fh.createWritable();
        await w.write(text); await w.close();
        StudioUI.flash(`Saved game\\maps\\${name}. The game plays it in place of its own ${m.id} from the next start (on this computer: refresh; online: after Publish.bat).`, 'ok');
        StudioUI.out(`Exported ${m.file.name} to game\\maps\\${name} (${m.file.def.boxes.length} parts).`);
        Sfx.play('go', 0.5);
        return;
      } catch (e) { UI.toast('Couldn\'t write into the folder (' + (e && e.message || e) + '): downloading it instead.'); }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    StudioUI.flash(`Downloaded ${name}: put it in your Web Rivals folder's game\\maps folder, and the game plays it in place of its own ${m.id}.`, 'ok');
  },

  // ---------------------------------------------------------------- keys
  key(e, down) {
    if (!this.on) return;
    const typing = Chat.isTyping() || StudioUI.typing() || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName));
    // (Roblox Studio's: Ctrl held as you scale, both sides at once; Shift, no snapping: the drag redone as the key goes)
    if (this.drag && /^(Control|Shift|Meta)/.test(e.code) && this.lastPtr) {
      const D = this.drag;
      if (/^Shift/.test(e.code)) D.free = down; else D.both = down;
      this.dragTo(this.lastPtr.x, this.lastPtr.y);
    }
    if (!down) { this.keys.delete(e.code); return; }
    const ctl = e.ctrlKey || e.metaKey, alt = e.altKey && !ctl, shift = e.shiftKey;
    const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (SdCode.key(e, ctl, e.altKey, shift) || SdCmd.key(e, ctl, e.altKey, shift)) { done(); return; }          // (in the script editor, the Command Bar: studiocode.js, studiocmd.js)
    // (Roblox Studio's F5: Play, Shift+F5: Stop, never the browser's refresh, which would lose a test; whatever has the keyboard)
    if (e.code === 'F5' && !ctl) { done(); if (e.repeat) return; if (shift) this.stopTest(); else if (!this.testing) { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); this.test(); } return; }
    // (a test: the keyboard's the game's, or a panel's once you've clicked in one, as Roblox Studio's (their ask, 2026-12-23). Esc gives
    // the mouse back, the test goes on: Shift+F5 or Stop ends it. Never the game's own Esc menu)
    if (this.testing) { if (SdLive.key(e, ctl, alt, shift, typing)) done(); return; }
    if (ctl && !e.altKey && !shift && e.code === 'KeyK') { done(); StudioUI.act('oclear'); return; }          // (Roblox Studio's: Output cleared)
    if (ctl && e.code === 'KeyS') { done(); if (typing) document.activeElement.blur(); UI.toast('Every change is saved as you make it.'); return; }      // (not the browser's Save page)
    if (typing) return;
    this.keys.add(e.code);
    if (e.code === 'Escape') { done(); if (StudioUI.closeMenus() || SdObj.cancel()) return; if (this.want) { this.wantPart(null); return; } if (this.sel.length) this.select([]); return; }
    // (their ask, 2026-12-22: "you can also check any shortcut in roblox studio and add in". In the Explorer (clicked last): the
    // arrows, Home and End; while a part's dragged: R turns it, T tips it)
    if (!ctl && !alt && /^(Arrow|Home|End)/.test(e.code) && StudioUI.exKey(e.code, shift)) { done(); return; }
    if (!ctl && !alt && SdObj.nudge(e.code, shift)) { done(); return; }
    if (this.drag && !ctl && !alt && (e.code === 'KeyR' || e.code === 'KeyT')) { done(); if (!e.repeat) this.turnDrag(e.code === 'KeyR' ? 1 : 0); return; }
    if (ctl && shift && e.code === 'KeyX') { done(); StudioUI.findRow(); return; }
    if (ctl && e.code === 'KeyI' && !shift) { done(); StudioUI.insertMenu(); return; }
    if (alt && e.code === 'KeyA') { done(); StudioUI.act('anchor'); return; }
    if (alt && e.code === 'KeyL') { done(); StudioUI.act('lock'); return; }
    if (alt && e.code === 'KeyP') { done(); StudioUI.act('pub'); return; }
    if (alt && e.code === 'KeyR') { done(); StudioUI.stepBox('turn'); return; }
    if (shift && !ctl && !alt && e.code === 'Digit2') { done(); StudioUI.stepBox('snap'); return; }
    if (ctl && (e.code === 'Equal' || e.code === 'NumpadAdd')) { done(); this.zoom(3); return; }
    if (ctl && (e.code === 'Minus' || e.code === 'NumpadSubtract')) { done(); this.zoom(-3); return; }
    if (ctl && e.code === 'KeyZ') { done(); if (shift) this.redo(); else this.undo(); return; }
    if (ctl && e.code === 'KeyY') { done(); this.redo(); return; }
    if (ctl && e.code === 'KeyC') { done(); this.copy(); return; }
    if (ctl && e.code === 'KeyX') { done(); if (this.copy()) this.del(); return; }
    if (ctl && e.code === 'KeyV') { done(); if (shift) StudioUI.act('pinto'); else this.paste(false); return; }      // (Ctrl+Shift+V: Paste Into, Roblox Studio's)
    if (e.code === 'F2') { done(); StudioUI.rename(); return; }
    if (ctl && e.code === 'KeyD') { done(); this.paste(true); return; }
    if (ctl && e.code === 'KeyR') { done(); this.turnSel(1); return; }
    if (ctl && e.code === 'KeyT') { done(); this.turnSel(0); return; }
    if (ctl && e.code === 'KeyL') { done(); this.setLocal(!this.local); Sfx.play('click', 0.4); return; }
    // (Roblox Studio's: Ctrl+G a Model, Ctrl+Alt+G a Folder, Ctrl+U ungroup)
    if (ctl && e.code === 'KeyG') { done(); this.group(e.altKey ? 'f' : 'm'); return; }
    if (ctl && e.code === 'KeyU') { done(); this.ungroup(); return; }
    if (ctl && e.code === 'KeyA') { done(); this.select([...this.view.keys()].filter(id => !sdIsSvc(this.view.get(id)))); return; }
    const tools = { Digit1: 'select', Digit2: 'move', Digit3: 'scale', Digit4: 'rotate' };
    if (tools[e.code] && !shift) { done(); this.setTool(tools[e.code]); return; }
    if (e.code === 'Delete' || e.code === 'Backspace') { done(); this.del(); return; }
    if (e.code === 'KeyF' && !ctl) { done(); this.focus(); return; }
    // (the game's own keys do nothing in here: Tab's list, the Esc menu, weapons...)
    if (!ctl && !/^(Key[WASDQE]|Shift|Control|Alt|Meta)/.test(e.code) && e.code !== 'Slash' && e.code !== 'Enter') e.stopImmediatePropagation();
  },

  // ---------------------------------------------------------------- touch (their answer, 2026-12-17: phones too)
  touchUi() { return Input.scheme === 'touch'; },
  /** a finger on the 3D view: on a handle, a drag of it; with another finger already on the view, the two fly the camera;
      in the left thumb's corner, a tap or (once it moves) the joystick; anywhere else a tap or (once it moves) a turn of
      the camera, or with Box on, a box to select with */
  tDown(e) {
    e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* (gone) */ }
    const F = this.fingers, f = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), k: 'tap' };
    const others = [...F.values()];
    if (others.some(g => g.k === 'drag' || g.k === 'two' || g.k === 'gui')) { f.k = 'none'; F.set(f.id, f); return; }
    const free = others.filter(g => g.k === 'tap' || g.k === 'look' || g.k === 'box');
    if (free.length) {
      const g = free[0];
      if (g.k === 'box') StudioUI.marquee(null);
      g.k = 'two'; f.k = 'two';
      F.set(f.id, f);
      this.pinch = { d: Math.hypot(f.x - g.x, f.y - g.y), mx: (f.x + g.x) / 2, my: (f.y + g.y) / 2 };
      return;
    }
    if (!this.drag && !this.tBox && !this.want && SdObj.tDown(e.clientX, e.clientY)) { f.k = 'gui'; F.set(f.id, f); return; }
    const h = this.want ? null : this.pickHandle(e.clientX, e.clientY);
    if (h && h.h && !this.drag) { f.k = 'drag'; F.set(f.id, f); this.startDrag(h, e); return; }
    if (!this.tStick && !this.tBox && this.inStickZone(e.clientX, e.clientY)) f.k = 'tapStick';      // (Box on: a box anywhere)
    F.set(f.id, f);
  },
  tMove(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.lx, dy = e.clientY - f.ly;
    f.x = e.clientX; f.y = e.clientY;
    const far = Math.hypot(f.x - f.x0, f.y - f.y0) > 9;
    if (f.k === 'tapStick' && far) {
      // (the stick's middle where the thumb landed, kept a reach in from the edge, as the game's)
      const R = MOB_STICK_R * (UI.scale || 1);
      f.x0 = clamp(f.x0, R + 8, innerWidth - R - 8); f.y0 = clamp(f.y0, R + 8, innerHeight - R - 8);
      f.k = 'stick'; this.tStick = f;
    }
    else if (f.k === 'tap' && far) f.k = this.tBox ? 'box' : 'look';
    if (f.k === 'drag') { if (this.drag) this.dragTo(f.x, f.y); }
    else if (f.k === 'gui') { if (SdObj.drag && far) SdObj.dragTo(f.x, f.y); }
    else if (f.k === 'stick') {
      // (full speed MOB_STICK_R layout pixels out, its dead zone the Settings' one, as the game's joystick: mobile.js)
      const R = MOB_STICK_R * (UI.scale || 1), sx = (f.x - f.x0) / R, sy = (f.y - f.y0) / R, m = Math.hypot(sx, sy), dz = clamp(Settings.data.touchDead, 0, 0.6);
      const k = m <= dz ? 0 : Math.min(1, (m - dz) / (1 - dz)) / m;
      this.stickV.x = sx * k; this.stickV.y = -sy * k;
      StudioUI.drawStick(f);
    } else if (f.k === 'look') {
      // (as the game's own turning on touch: a swipe across the screen half a turn at sensitivity 1, mobile.js)
      const k = MOB_LOOK * Settings.data.touchSens / innerWidth * ROBLOX_RAD_PER_PX;
      this.cam.yaw -= dx * k;
      this.cam.pitch = clamp(this.cam.pitch - dy * k * 0.77, -1.55, 1.55);
    } else if (f.k === 'box') StudioUI.marquee(f.x0, f.y0, f.x, f.y);
    else if (f.k === 'two') this.tTwo();
    f.lx = f.x; f.ly = f.y;
  },
  /** two fingers: spreading them flies in (as the wheel), pinching flies out; sliding both moves the camera with them */
  tTwo() {
    const two = [...this.fingers.values()].filter(g => g.k === 'two'), P = this.pinch;
    if (two.length !== 2 || !P) return;
    const [a, b] = two, d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, c = this.cam;
    const f = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    const r = new THREE.Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw)), u = r.clone().cross(f);
    const fly = (d - P.d) / innerHeight * 40 * this.speed, pan = 30 * this.speed / innerHeight, px = (mx - P.mx) * pan, py = (my - P.my) * pan;
    c.x += f.x * fly - r.x * px + u.x * py; c.y += f.y * fly - r.y * px + u.y * py; c.z += f.z * fly - r.z * px + u.z * py;
    P.d = d; P.mx = mx; P.my = my;
  },
  tUp(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.k === 'drag') { if (this.drag) this.endDrag(); }
    else if (f.k === 'gui') { const D = SdObj.drag; if (D && D.moved && e.type !== 'pointercancel') SdObj.end(); else { SdObj.cancel(); if (e.type !== 'pointercancel' && !SdObj.tap(f.x, f.y, this.tMulti)) this.tap(f.x, f.y); } }
    else if (f.k === 'stick') { this.tStick = null; this.stickV.x = this.stickV.y = 0; StudioUI.drawStick(null); }
    else if (f.k === 'box') { StudioUI.marquee(null); if (e.type !== 'pointercancel') this.boxSelect(f.x0, f.y0, f.x, f.y, this.tMulti); }
    else if ((f.k === 'tap' || f.k === 'tapStick') && e.type !== 'pointercancel' && performance.now() - f.t0 < 600) this.tap(f.x, f.y);
    if (f.k === 'two') { for (const g of this.fingers.values()) if (g.k === 'two') g.k = 'none'; this.pinch = null; }
  },
  /** a tap: what's under it selected (Multi on: added or taken off, as Shift); a second tap there soon after picks what's on the
      part (its GUI's object, its Decal: a double-click's), and looks at the part (F) if there's nothing on it */
  tap(x, y) {
    if (this.want) { this.gotPart(this.pick(x, y)); this.lastTap = null; return; }
    if (SdObj.tap(x, y, this.tMulti)) { this.lastTap = null; Sfx.play('click', 0.25); return; }
    const id = this.pick(x, y), now = performance.now(), L = this.lastTap;
    if (L && L.id === id && now - L.t < 380) {
      this.lastTap = null;
      const on = SdObj.dbl(x, y);
      if (on || id) { if (!on) { this.select([this.topOf(id)]); this.focus(); } Sfx.play('click', 0.3); return; }
    }
    this.lastTap = { id, t: now };
    if (id) this.select([this.topOf(id)], this.tMulti); else if (!this.tMulti) this.select([]);
    Sfx.play('click', 0.25);
  },
  /** the joystick's corner: the game's own (mobile.js; on the right with Settings' left-handed layout) */
  inStickZone(x, y) { return Mobile.inStickZone(x / innerWidth, y / innerHeight); },
  /** every finger let go (in, out, a test) */
  tLetGo() {
    if (this.drag) this.endDrag();
    SdObj.cancel();
    this.fingers.clear(); this.tStick = null; this.stickV.x = this.stickV.y = 0; this.tUpDown = 0; this.pinch = null;
    StudioUI.drawStick(null); StudioUI.marquee(null);
  },

  // ---------------------------------------------------------------- Test: walk it as a player, in the 3D view, all the panels still
  // there and working, on the game that's running (their ask, 2026-12-23: studiolive.js)
  /** the game's room (core.js View): the 3D view between the panels, under the scripts' tabs if there are any */
  placeView() {
    const V = this.viewRect(), z = UI.scale || 1, top = SdCode.el && SdCode.tabs.length ? SdCode.el.querySelector('.sc-tabs').offsetHeight : 0;
    View.set({ x: V.x * z, y: (V.y + top) * z, w: V.w * z, h: (V.h - top) * z });
  },
  test() {
    if (this.testing) return;
    const { p } = this.aimPoint(), pl = G.player;
    this.tLetGo();
    SdCode.saveAll();
    if (SdCode.cur) SdCode.show(null);          // (the 3D view in front)
    SdLive.begin();
    this.testing = true;
    this.wantPart(null);
    this.camSaved = Object.assign({}, this.cam);
    this.select([]);
    this.giz.visible = false;
    this.dropRigs();
    const d = this.def(true);
    World.setBoxes(d.boxes, false, d.ids, d.loose);
    Inst.setScreen(d.ui, true);         // (its ScreenGuis as they're made, whatever the last test did to them)
    this.dirty = false;
    Rigs.spawn(d);                      // (its Rigs, to shoot at: rigs.js)
    Rules.set(d.start);                 // (its walk, jump and pull: core.js)
    pl.team = 'range';
    pl.setUnarmed(false);
    pl.setLoadout(Settings.data.loadout.slice());
    pl.spawn({ x: p.x, y: p.y + 0.1, z: p.z, yaw: this.cam.yaw });
    G.cam.mode = 'fp'; G.cam.yaw = this.cam.yaw; G.cam.pitch = 0;
    UI.setHud('combat');
    UI.renderHotbar(); UI.onWeaponChanged();
    if (this.overlay) this.overlay.visible = false;
    StudioUI.testing(true);
    this.placeView();
    Input.lock();
    Chat.system(this.touchUi() ? 'Testing the map: the game\'s touch controls; Stop (at the top) to go back to editing.'
      : 'Testing the map: click the view to look round, Esc for the mouse back. Stop (Shift+F5) goes back to editing.');
    RbxGame.start(d);                   // (its scripts: rbx_game.js)
  },
  updateTest(dt) {
    const p = G.player, free = SdLive.free;          // (free: the panels are on the server's game, the camera's the editor's)
    SdCode.tick(); SdCmd.tick(dt);
    if (StudioUI.touchOn !== (Input.scheme === 'touch')) StudioUI.touch();
    this.placeView();
    if (free) { G.cam.mode = 'tp'; p.wish.set(0, 0, 0); } else PlayerCtl.update(dt);
    p.update(dt, false);
    if (!p.alive && p.deadT > 1.2) { const s = this.camSaved; p.spawn({ x: s.x, y: 0, z: s.z, yaw: s.yaw }); }
    Rigs.update(dt);
    Inst.tick(dt, free ? null : p);                 // (the map's ProximityPrompts work in a test: instances.js)
    for (const a of G.agents) if (a !== p) a.animate(dt, true);
    p.animate(dt, free || PlayerCtl.showBody());
    if (free) this.fly(dt); else PlayerCtl.placeCamera(dt);
    SdLive.tick();
  },
  stopTest(quiet) {
    if (!this.testing) return;
    this.testing = false;
    if (RbxGame.on) this.litNow = null;          // (its Lighting as the map has it again, whatever a script made of it: rebuild)
    RbxGame.stop(); Rules.set(null);
    Inst.stop();
    Inst.setScreen(this.def().ui, true);
    Rigs.clear();
    Physics.clear();
    const p = G.player;
    p.alive = false; p.rig.root.visible = false;
    p.setUnarmed(true);
    VM.hide && VM.hide();
    G.cam.mode = 'tp';
    Input.unlock();
    UI.setHud('lobby');
    Object.assign(this.cam, this.camSaved || {});
    if (this.overlay) this.overlay.visible = true;
    View.set(null);
    this.keys.clear(); Input.clearHeld();
    if (this.reload) { this.reload = false; this.loadWorld(); }
    SdLive.end();
    StudioUI.testing(false);
    this.dirty = true;
    if (!quiet) Sfx.play('click', 0.5);
  },

  // ---------------------------------------------------------------- Publish
  /** where bots wander on it: open floor, spread out (World's colliders: the map as it is now) */
  waypoints() {
    const [sx, sz] = this.extent(), out = [], step = Math.max(6, Math.round(Math.max(sx, sz) / 12));
    for (let x = -sx / 2 + step / 2; x < sx / 2; x += step) for (let z = -sz / 2 + step / 2; z < sz / 2; z += step) {
      if (World.boxFree(x, 0.06, z, 0.75, 2.6)) out.push([sdR(x), sdR(z)]);
    }
    return out.slice(0, 80);
  },
  publish() {
    const v = [...this.view.values()];
    const a = v.filter(s => !sdIsPart(s) && s.sp === 'a').length, b = v.filter(s => !sdIsPart(s) && s.sp === 'b').length;
    // (the lobby and the Shooting Range have no sides: mapstore.js place)
    if ((!a || !b) && !CMAP_PLACES.includes(this.id)) { UI.toast('Place at least one blue start and one red start first (Insert, Starts).'); Sfx.play('empty', 0.6); return; }
    World.setBoxes(this.def().boxes, false);
    // (the camera as you publish: the map's picture is taken from there (their ask, 2026-12-21: "the last screen creator
    // publish is going to be the camera position that show how the map look like"), unless it has a ThumbnailCamera)
    const C = World.camera;
    this.commit([['m', { pcam: { p: [sdR(C.position.x), sdR(C.position.y), sdR(C.position.z)], q: C.quaternion.toArray().map(x => Math.round(x * 1e4) / 1e4), f: Math.round(C.fov) } }]], 0);
    Net.send({ t: 'sd_pub', wp: this.waypoints() });
    this.dirty = true;
    StudioUI.flash('Publishing…');
    StudioPage.picOf(this.id);           // (its picture, for Create, as it's published)
  }
};
