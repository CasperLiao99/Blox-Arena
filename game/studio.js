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
  tcam: { n: 'ThumbnailCamera', g: 'Map', ic: 'tcam', v: [0.5, 0.36, 0.6, '#2b2f38', 'smooth', false, 0], p: { cn: 'ThumbnailCamera', cs: 0 } }
};
/** the ClassNames a part can have (sdWithProps keeps no other): a Part (none), a RangeDoor, a QueuePad, a QueueScreen; and
    each one's own properties (qm GameMode, qt Team, qs its QueueScreen's ScreenId; qi a screen's ScreenId, qf its Face,
    qb its Background, qc its Text, qa its Accent ('' the pad's team's), qg 0: no grid) */
const SD_CLASSES = { RangeDoor: [], QueuePad: ['qm', 'qt', 'qs'], QueueScreen: ['qi', 'qf', 'qb', 'qc', 'qa', 'qg'], ThumbnailCamera: ['fov'] };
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
   (Alt: just the part); a Folder only keeps things together. Neither reaches the game: Publish leaves them out */
const sdIsGroup = v => !!v && !Array.isArray(v) && (v.g === 'm' || v.g === 'f');
const sdIsStart = v => !!v && !Array.isArray(v) && typeof v.sp === 'string';
/* Rigs (their ask, 2026-12-21: "add Rig like roblox studio Rig but in this studio's rig ... two types of Rig one is DPS rig
   ... and the other is normal rig and both rig can also set health ... "inf""): { rg: 'd' a DPS Rig | 'n' a Rig, x, y, z (its
   feet), yaw, n?: its Name, dn?: the name over its head, hp? / mhp?: its Health / MaxHealth (a number, or 'inf'), c?: [skin,
   shirt, pants], rs?: seconds till it stands again once it's down (0: never), p?: what it's in }. In the game: rigs.js */
const sdIsRig = v => !!v && !Array.isArray(v) && (v.rg === 'd' || v.rg === 'n');
/* the StarterGui (their ask, 2026-12-21: "add every UI roblox studio have"): one item, { u: 'sgui', k: its ScreenGuis } */
const sdIsUi = v => !!v && !Array.isArray(v) && v.u === 'sgui';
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
/* a map's Lighting (their ask, 2026-12-21: "make anything editable"): what world.js load() reads of a map's theme, each
   with its kind (col: a colour, num: lo..hi, studs: a length in units shown in studs, bool) and what it is when the map
   doesn't say (world.js's own). The server's sdMeta checks the same (SD_THEME there) */
const SD_THEME = {
  skyTop: { n: 'Sky Top', k: 'col', d: '#4a86d8' },
  skyHorizon: { n: 'Sky Horizon', k: 'col', d: '#dbe8f5' },
  ground: { n: 'Baseplate', k: 'col', d: '#bfc2c0' },
  clouds: { n: 'Clouds', k: 'bool', d: true },
  fog: { n: 'Fog Color', k: 'col', d: '' },
  fogNear: { n: 'Fog Start', k: 'studs', lo: 0, hi: 2000, d: 80 },
  fogFar: { n: 'Fog End', k: 'studs', lo: 10, hi: 4000, d: 210 },
  sun: { n: 'Sun Brightness', k: 'num', lo: 0, hi: 6, d: 2 },
  hemi: { n: 'Ambient', k: 'num', lo: 0, hi: 3, d: 0.55 },
  hemiSky: { n: 'Ambient Sky', k: 'col', d: '#d6e6ff' },
  hemiGround: { n: 'Ambient Ground', k: 'col', d: '#c6c4bf' },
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
    StudioUI.init();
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
      for (const k of ['n', 'dn', 'hp', 'mhp', 'c', 'rs']) if (r[k] !== undefined) o[k] = r[k];
      items.push([sdNewId(), o]);
    }
    if (Array.isArray(map.ui) && map.ui.length) { const k = instPackList(map.ui, 'sgui'); if (k.length) items.push([sdNewId(), { u: 'sgui', k }]); }
    // (its lighting as it is: the fog, the sun, the light from the sky, all of it editable now: Lighting, their ask 2026-12-21)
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
    return { base: null, meta: { name, theme: { skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' } }, items };
  },
  onOpen(m) {
    if (!this.canUse()) return;
    this.opening = null;
    this.id = m.id; this.base = m.base || null; this.live = !!m.live; this.rev = m.rev | 0;
    this.doc = new Map(Array.isArray(m.items) ? m.items : []);
    this.metaDoc = m.meta; this.meta = m.meta;
    this.pend = []; this.view = new Map(this.doc); this.sel = []; this.hist = []; this.fut = []; this.saved = true;
    StudioUI.setHist(m.log, m.made);
    this.me = m.me || '#3d8bff';
    for (const w of this.who.values()) this.dropWho(w);
    this.who.clear();
    if (!this.on) this.enter(); else { this.loadWorld(); StudioUI.renderRibbon(); }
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
      else if (op[0] === 'm') meta = op[1];
    }
    if (meta) this.metaDoc = meta;
    this.rev = m.rev | 0;
    if (m.by === Net.id) this.pend = this.pend.filter(p => p.seq !== m.seq);
    if (m.ops && m.ops.length) this.saved = false;
    this.refreshView(!!meta);
  },
  /** someone restored the map to how it was at a point in its history (their ask, 2026-12-21: "I want the history
      restoreable"): the whole map as the server has it now. Undo can't reach back past it (restoring again can) */
  onReset(m) {
    if (!this.on || m.id !== this.id) return;
    if (this.drag) { this.drag = null; StudioUI.turnTip(null); }
    this.doc = new Map(Array.isArray(m.items) ? m.items : []);
    this.metaDoc = m.meta; this.meta = m.meta; this.rev = m.rev | 0;
    this.pend = []; this.hist = []; this.fut = []; this.obj = null;
    this.view = new Map(this.doc);
    this.sel = this.sel.filter(id => this.view.has(id));
    this.saved = false;
    this.loadWorld();
    StudioUI.renderTop(); StudioUI.render();
    const was = m.orig && MapStore.built[m.orig];
    StudioUI.flash(was ? `${m.by || 'Someone'} put the map back to the game's own ${was.name}.` : `${m.by || 'Someone'} restored the map to how it was ${m.when ? sduWhen(m.when) : 'earlier'}.`, 'warn');
  },
  /** the view again: the server's map, your changes still on their way laid on top */
  refreshView(metaChanged) {
    const v = new Map(this.doc);
    let meta = this.metaDoc;
    for (const p of this.pend) meta = this.applyOps(v, p.ops) || meta;
    const oldTheme = this.meta && JSON.stringify(this.meta.theme);
    this.view = v; this.meta = meta;
    this.sel = this.sel.filter(id => v.has(id));
    if (metaChanged && JSON.stringify(meta.theme) !== oldTheme) this.loadWorld();
    else this.dirty = true;
    StudioUI.render();
  },
  applyOps(map, ops) {
    let meta = null;
    for (const op of ops) {
      if (op[0] === 'a') map.set(op[1], op[2]);
      else if (op[0] === 's') { if (map.has(op[1])) map.set(op[1], op[2]); }
      else if (op[0] === 'd') map.delete(op[1]);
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
    const seq = ++this.seq;
    this.pend.push({ seq, ops });
    const meta = this.applyOps(this.view, ops);
    this.saved = false;
    Net.send({ t: 'sd_op', seq, ops, st: st || 0 });
    if (meta) { const th = JSON.stringify(this.meta.theme) !== JSON.stringify(meta.theme); this.meta = meta; if (th) this.loadWorld(); }
    this.sel = this.sel.filter(id => this.view.has(id));
    this.dirty = true;
    StudioUI.render();
  },
  /** changes ([[id, value or null: gone]]): yours, on the undo list (before: what to go back to, if not what's there now;
      quiet: no step in the history, a drag's stream put back as it was) */
  put(changes, opts) {
    const o = opts || {}, ops = [], before = [];
    for (const [id, v] of changes) {
      const was = this.view.has(id) ? this.view.get(id) : null;
      before.push([id, o.before && o.before.has(id) ? o.before.get(id) : was]);
      if (v === null) { if (was !== null) ops.push(['d', id]); }
      else ops.push([was !== null ? 's' : 'a', id, v]);
    }
    if (!o.noHist) { this.hist.push({ before, after: changes.slice() }); if (this.hist.length > 120) this.hist.shift(); this.fut = []; }
    this.commit(ops, o.quiet ? 0 : 1);
  },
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
    if (e.mb) this.commit([['m', e.mb]], 1); else this.put(e.before.filter(([id, v]) => v !== null || this.view.has(id)), { noHist: true });
    this.fut.push(e);
    Sfx.play('click', 0.4);
  },
  redo() {
    const e = this.fut.pop();
    if (!e) { UI.toast('Nothing to redo.'); return; }
    if (e.ma) this.commit([['m', e.ma]], 1); else this.put(e.after, { noHist: true });
    this.hist.push(e);
    Sfx.play('click', 0.4);
  },

  // ---------------------------------------------------------------- in and out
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
    StudioUI.enter();
    StudioPage.opened();
  },
  /** out: back to Create on the website (studiopage.js; quiet: the server's already let you go; why: what to say) */
  leave(quiet, why) {
    if (!this.on) return;
    if (this.testing) this.stopTest(true);
    if (!quiet) Net.send({ t: 'sd_close' });
    this.on = false; this.id = null; this.drag = null;
    this.tLetGo();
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
  /** the map as the game plays it (World.load, a test, Publish): the parts in order, the starts by side */
  def() {
    const boxes = [], sp = { a: [], b: [], c: [], d: [], ffa: [] }, rigs = [], ui = [];
    for (const v of this.view.values()) {
      if (sdIsPart(v)) boxes.push(v);
      else if (sdIsStart(v)) sp[v.sp === 'f' ? 'ffa' : v.sp].push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw });
      else if (sdIsRig(v)) rigs.push(Object.assign({ t: v.rg }, v));
      else if (sdIsUi(v) && v.k) ui.push(...v.k);
    }
    const m = this.meta;
    return { id: this.id, name: m.name, size: this.extent(), open: true, theme: m.theme, boxes, pcam: m.pcam || null, spawns: { a: sp.a, b: sp.b, c: sp.c, d: sp.d, ffa: sp.ffa.length ? sp.ffa : sp.a.concat(sp.b) }, exits: [], waypoints: [[0, 0]], rigs, ui };
  },
  loadWorld() {
    const d = this.def();
    World.load(d);
    Inst.setScreen(d.ui);
    this.lastBoxes = d.boxes;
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
    World.setBoxes(boxes, false);
    Inst.setScreen(this.def().ui);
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
      const c = v.c || SD_RIGS[v.rg].c, key = c.join();
      let r = this.rigViews.get(id);
      if (r && r.key !== key) { r.a.destroy(); r = null; }
      if (!r) {
        const a = new Agent({ name: v.dn || v.n || SD_RIGS[v.rg].n, team: 'dummy', kind: 'dummy', unarmed: true, colors: { skin: c[0], shirt: c[1], pants: c[2] } });
        a.spawn({ x: v.x, y: v.y, z: v.z, yaw: v.yaw });
        r = { a, key };
        this.rigViews.set(id, r);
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
    const val = id => (lifted && lifted.has(id) ? lifted.get(id) : this.view.get(id));
    const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const vals = lifted ? new Map([...this.view, ...lifted]) : null;
    const boxLines = (ids, col, px, op) => {
      const pos = [];
      for (const id of ids) {
        const v = val(id);
        if (!v || sdIsUi(v)) continue;
        // (a Model or a Folder: one box round all that's in it, as Roblox Studio's)
        let c;
        if (sdIsGroup(v)) {
          const bx = this.boxOf(this.leaves([id]), vals);
          if (!bx) continue;
          const lo = bx.lo, hi = bx.hi;
          c = SD_CORNERS.map(([i, j, k]) => [i < 0 ? lo.x : hi.x, j < 0 ? lo.y : hi.y, k < 0 ? lo.z : hi.z]);
        } else c = this.cornerList(v, 0);
        for (const [a, b] of EDGES) pos.push(...c[a], ...c[b]);
      }
      if (!pos.length) return;
      g.add(sdLines(pos, col, px, op));
    };
    for (const w of this.who.values()) boxLines(w.sel || [], w.c, 2);
    // (what the pointer's on, thinner and paler, as Roblox Studio's hover; then yours, thicker)
    if (this.hover && !this.sel.includes(this.hover) && this.view.has(this.hover)) boxLines([this.hover], '#9fe0ff', 2, 0.9);
    boxLines(this.sel, '#2fb6ff', 3.2);
    // (each ThumbnailCamera: what it sees, as lines out from it to a 16:9 frame, yellow; the selected one brighter)
    for (const [id, v] of this.view) {
      if (!sdIsPart(v) || sdProps(v).cn !== 'ThumbnailCamera') continue;
      const q = sdQuat(v, new THREE.Quaternion()), c = new THREE.Vector3(v[0], v[1], v[2]), L = 2.2, f = (sdProps(v).fov || 70) * Math.PI / 360;
      const hy = Math.tan(f) * L, hx = hy * 16 / 9, P = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => new THREE.Vector3(x, y, -L).applyQuaternion(q).add(c));
      const pts = [];
      for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; pts.push(c.x, c.y, c.z, a.x, a.y, a.z, a.x, a.y, a.z, b.x, b.y, b.z); }
      const up = new THREE.Vector3(0, hy * 1.35, -L).applyQuaternion(q).add(c), u0 = new THREE.Vector3(-hx * 0.3, hy * 1.05, -L).applyQuaternion(q).add(c), u1 = new THREE.Vector3(hx * 0.3, hy * 1.05, -L).applyQuaternion(q).add(c);
      pts.push(u0.x, u0.y, u0.z, up.x, up.y, up.z, up.x, up.y, up.z, u1.x, u1.y, u1.z);         // (its top: a little roof over the frame)
      g.add(sdLines(pts, this.sel.includes(id) ? '#ffe066' : '#c9a43a', this.sel.includes(id) ? 2.5 : 1.5, this.sel.includes(id) ? 1 : 0.7));
    }
    // (Attachments (their ask, 2026-12-21): the selected part's as small green balls, through it; the one selected bigger, its
    // Axis (its X) yellow and its SecondaryAxis (its Y) orange, as Roblox Studio's)
    const atSel = this.attSel();
    for (const id of this.sel) {
      const v = val(id);
      if (!sdIsPart(v)) continue;
      const q = sdQuat(v, new THREE.Quaternion()), c = new THREE.Vector3(v[0], v[1], v[2]);
      const walk = (list, path) => {
        for (const k of list || []) {
          if (k.c !== 'Attachment') continue;
          const p = path.concat(k.i), on = atSel && atSel.id === id && atSel.path.join('/') === p.join('/');
          const w = instAttPos(k, c, q, new THREE.Vector3());
          const ball = new THREE.Mesh(new THREE.SphereGeometry(on ? 0.13 : 0.09, 14, 10), new THREE.MeshBasicMaterial({ color: on ? '#7dffae' : '#3fcf6a', depthTest: false, transparent: true }));
          ball.userData.own = true; ball.position.copy(w); ball.renderOrder = 998;
          g.add(ball);
          if (on) {
            const qa = q.clone().multiply(instQuat(k.ori));
            for (const [ax, col] of [[0, '#ffd84a'], [1, '#ff9a2e']]) {
              const d = SD_AX[ax].clone().applyQuaternion(qa), e = w.clone().addScaledVector(d, 0.55);
              g.add(sdLines([w.x, w.y, w.z, e.x, e.y, e.z], col, 3, 1));
              const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 10), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }));
              tip.userData.own = true; tip.renderOrder = 998; tip.position.copy(e);
              tip.quaternion.setFromUnitVectors(SD_AX[1], d);
              g.add(tip);
            }
          }
          walk(k.k, p);
        }
      };
      walk(Inst.kids(v), []);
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
    if (sdIsRig(v)) return [new THREE.Vector3(v.x - 0.62 - p, v.y - p, v.z - 0.62 - p), new THREE.Vector3(v.x + 0.62 + p, v.y + STAND_HEIGHT + 0.1 + p, v.z + 0.62 + p)];
    return [new THREE.Vector3(v.x - 0.9 - p, v.y - p, v.z - 0.9 - p), new THREE.Vector3(v.x + 0.9 + p, v.y + 2.6 + p, v.z + 0.9 + p)];
  },
  /** its eight corners ([x, y, z] each, SD_CORNERS' order) in the world: a part's own turned box (pad: a little bigger) */
  cornerList(v, pad) {
    const p = pad || 0;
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
  /** the box round a set of ids: { lo, hi, c (its middle) } */
  boxOf(ids, vals) {
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    // (a Model or a Folder: what's in it)
    if (!vals && ids.some(id => sdIsGroup(this.view.get(id)))) ids = this.leaves(ids);
    for (const id of ids) {
      const v = vals ? vals.get(id) : this.view.get(id);
      if (!v || sdIsGroup(v) || sdIsUi(v)) continue;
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
      const v = vals ? vals.get(id) : this.view.get(id);
      if (!v || sdIsGroup(v) || sdIsUi(v)) continue;
      for (const c of this.cornerList(v)) { p.set(c[0], c[1], c[2]).applyQuaternion(qi); lo.min(p); hi.max(p); }
    }
    if (lo.x === Infinity) return null;
    return { c: lo.clone().add(hi).multiplyScalar(0.5).applyQuaternion(q), half: hi.clone().sub(lo).multiplyScalar(0.5) };
  },
  /** the way the handles point: the world's, or the first selected part's own (Local, Ctrl+L, as Roblox Studio's). Scale's are
      always the part's own: its handles sit on its own faces, as Roblox's do */
  frame(q) {
    q = q || new THREE.Quaternion();
    // (a Model or several parts: the world's, the box round them all, as Roblox Studio scales a group)
    const one = this.sel.length === 1 && sdIsPart(this.view.get(this.sel[0]));
    if ((this.tool === 'scale' && one) || this.local) {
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
    if (!typing && !K.has('ControlLeft') && !K.has('ControlRight')) {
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
    if (Input.mouse.wheel) { const d = -Input.mouse.wheel * 3.2 * this.speed; c.x += f.x * d; c.y += f.y * d; c.z += f.z * d; }
    const cam = World.camera;
    // (looked through a ThumbnailCamera (tcamLook): its FieldOfView till you move or turn)
    if (this.fovWas && (mv.lengthSq() > 0 || Input.mouse.wheel || (Input.locked && (Input.mouse.dx || Input.mouse.dy)))) { cam.fov = this.fovWas; this.fovWas = 0; cam.updateProjectionMatrix(); }
    cam.position.set(c.x, c.y, c.z);
    cam.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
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
    this.placeGizmo();
  },

  // ---------------------------------------------------------------- picking
  /** the pointer's ray (client x, y) */
  rayAt(x, y) {
    const ndc = new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    this._ray.setFromCamera(ndc, World.camera);
    return this._ray.ray;
  },
  /** the nearest part or start under the pointer: its id, or null. A part is hit as its shape is (a ball round, a wedge's
      slope, at any angle: in its own frame); a Locked one isn't (Roblox's Locked: the Explorer still selects it) */
  pick(x, y) {
    const ray = this.rayAt(x, y), box = new THREE.Box3(), hit = new THREE.Vector3(), qi = new THREE.Quaternion(), c = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const [id, v] of this.view) {
      let t, inside;
      if (sdIsGroup(v) || sdIsUi(v)) continue;
      if (sdIsPart(v)) {
        if (sdProps(v).l) continue;
        sdQuat(v, qi).invert();
        o.copy(ray.origin).sub(c.set(v[0], v[1], v[2])).applyQuaternion(qi);
        d.copy(ray.direction).applyQuaternion(qi);
        t = sdHitLocal(v, o, d);
        if (t < 0) continue;
        inside = t === 0;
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
      if (p && (p === id || !sdIsGroup(this.view.get(p)))) p = null;
      const k = p || '';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(id);
    }
    // (a loop of groups each in the other, from two people's changes crossing: the ones in it shown in the Workspace)
    const seen = new Set(), reach = id => { if (seen.has(id)) return; seen.add(id); for (const c of m.get(id) || []) reach(c); };
    reach('');
    for (const [id, v] of this.view) if (!seen.has(id) && sdIsGroup(v)) { m.get('').push(id); const p = sdParent(v); if (m.has(p)) m.set(p, m.get(p).filter(x => x !== id)); reach(id); }
    return m;
  },
  /** every id in these (a Model's, a Folder's: all that's in it, however deep), the groups too (with: false: only parts
      and starts) */
  under(ids, withGroups, cm) {
    const C = cm || this.childMap(), out = [], seen = new Set();
    const go = id => {
      if (seen.has(id) || !this.view.has(id)) return;
      seen.add(id);
      const v = this.view.get(id);
      if (sdIsGroup(v)) { if (withGroups) out.push(id); for (const c of C.get(id) || []) go(c); } else if (!sdIsUi(v)) out.push(id);      // (the StarterGui: a service, not moved, copied or deleted)
    };
    for (const id of ids) go(id);
    return out;
  },
  /** the parts and starts what's selected stands for (a Model, a Folder: what's in it) */
  leaves(ids) { return this.under(ids || this.sel, false); },
  /** of what's selected, those not inside another one that's selected (what Group, Copy, Delete take as they are) */
  roots(ids) {
    const s = new Set(ids || this.sel);
    return (ids || this.sel).filter(id => !sdIsUi(this.view.get(id))).filter(id => { for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) if (s.has(p)) return false; return true; });
  },
  /** what a click on a part in the 3D view selects: the outermost Model it's in (Roblox's), or itself */
  topOf(id) {
    let top = id;
    for (let p = sdParent(this.view.get(id)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) { const g = this.view.get(p); if (!sdIsGroup(g)) break; if (g.g === 'm') top = p; }
    return top;
  },
  /** is a inside b (however deep)? */
  isIn(a, b) { for (let p = sdParent(this.view.get(a)), n = 0; p && n < 64; p = sdParent(this.view.get(p)), n++) if (p === b) return true; return false; },
  /** Ctrl+G (a Model) / Ctrl+Alt+G (a Folder): what's selected, in a new one where the first of them was */
  group(kind) {
    const r = this.roots();
    if (!r.length) { UI.toast('Select something to group first.'); Sfx.play('empty', 0.5); return; }
    const par = sdParent(this.view.get(r[0])), pid = par && sdIsGroup(this.view.get(par)) ? par : null, gid = sdNewId();
    this.put([[gid, Object.assign({ g: kind, n: SD_GROUPS[kind].n }, pid ? { p: pid } : {})], ...r.map(id => [id, sdWithParent(this.view.get(id), gid)])]);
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
  /** the Explorer's drag: ids into a Model or a Folder (pid; null: the Workspace) */
  reparent(ids, pid) {
    if (pid && !sdIsGroup(this.view.get(pid))) return;
    const ch = this.roots(ids).filter(id => id !== pid && !(pid && this.isIn(pid, id)) && sdParent(this.view.get(id)) !== pid)
      .map(id => [id, sdWithParent(this.view.get(id), pid)]);
    if (!ch.length) return;
    this.put(ch);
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
    this.obj = obj ? { id: obj.id, path: obj.path.slice() } : null;
    this.objs = [];             // (more objects selected with it: selectObjs)
    const list = ids.filter(id => this.view.has(id));
    if (obj) StudioUI.reveal(obj.id, obj.path); else if (list.length) StudioUI.reveal(list[0]);          // (the Explorer opens what it's in, as Roblox Studio's)
    if (add) { const s = new Set(this.sel); for (const id of list) { if (s.has(id)) s.delete(id); else s.add(id); } this.sel = [...s]; }
    else this.sel = list;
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
      if (sdIsGroup(val) || sdIsUi(val) || sdProps(val).l) continue;           // (Locked: not from the 3D view)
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
      if (t === id) out.push(id);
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
    const bx = this.sel.length && this.tool !== 'select' ? this.boxIn(D ? [...D.start.keys()] : this.leaves(), q, vals) : null;
    g.visible = !!bx;
    if (!bx) return;
    // (the rings stay where the turn goes round while you turn; bigger to grab on a touch screen)
    const at = D && D.h.h === 'rotate' ? D.c : bx.c;
    const k = Math.max(0.35, World.camera.position.distanceTo(at) * 0.075) * (this.touchUi() ? 1.45 : 1);
    g.position.copy(at);
    g.quaternion.copy(q);
    g.userData.move.visible = this.tool === 'move';
    g.userData.rotate.visible = this.tool === 'rotate';
    g.userData.scale.visible = this.tool === 'scale';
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
    if (e.button !== 0 || Input.locked) return;
    const h = this.pickHandle(e.clientX, e.clientY);
    if (h && h.h) { this.startDrag(h, e); e.preventDefault(); return; }
    // (on a part: a drag moves it, as Roblox Studio's; on nothing: a box to select with)
    const on = this.pick(e.clientX, e.clientY);
    this.press = { x: e.clientX, y: e.clientY, add: e.shiftKey || e.ctrlKey || e.metaKey, alt: e.altKey, box: false, on };
    if (e.altKey) e.preventDefault();
  },
  moveP(e) {
    if (!this.on) return;
    if (this.fingers.has(e.pointerId)) { this.tMove(e); return; }
    if (e.pointerType === 'touch') return;
    this.lastPtr = { x: e.clientX, y: e.clientY };
    if (this.drag) { this.dragTo(e.clientX, e.clientY, e); return; }
    const p = this.press;
    if (!p) {
      // (what's under the pointer, a few times a second: its lines, paler)
      const now = performance.now();
      if (now - this.hoverT > 45 && !Input.locked) {
        this.hoverT = now;
        const over = e.target === $('game-canvas') ? this.pick(e.clientX, e.clientY) : null;
        this.setHover(over ? (e.altKey ? over : this.topOf(over)) : null);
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
    if (this.drag) { this.endDrag(); return; }
    const p = this.press;
    this.press = null;
    if (!p || e.button !== 0 || e.type === 'pointercancel') { if (p && p.box) StudioUI.marquee(null); return; }
    if (p.box) { StudioUI.marquee(null); this.boxSelect(p.x, p.y, e.clientX, e.clientY, p.add, p.alt); return; }
    const id = this.pick(e.clientX, e.clientY);
    // (a part in a Model: the Model, as Roblox Studio's; Alt held: the part itself)
    if (id) { const t = p.alt ? id : this.topOf(id); this.select([t], p.add); }
    else if (!p.add) this.select([]);
  },
  /** a handle grabbed: what's selected comes out of the map, to be drawn on its own while it moves. The frame (q) and the
      handle's axis in the world (A) stay as they were when it was grabbed */
  /** a part dragged by itself (not a handle), as Roblox Studio's: what's selected (it, first, if it isn't) goes with the
      pointer. Auto Align on: resting on whatever's under the pointer, against its face, snapped to the grid along it; off:
      sliding at the height it was grabbed at */
  startFree(p, e) {
    const t = p.alt ? p.on : this.topOf(p.on);
    if (!this.sel.includes(t)) this.select([t]);
    const ids = this.leaves(), start = new Map(ids.map(id => [id, this.view.get(id)])), bx = this.boxOf(ids);
    if (!bx || !ids.length) return;
    if (ids.some(id => sdProps(this.view.get(id)).l)) { UI.toast('A Locked part doesn\'t move: unlock it first (Properties).'); return; }
    const ray = this.rayAt(p.x, p.y), grab = new THREE.Vector3();
    if (!ray.intersectBox(new THREE.Box3(bx.lo, bx.hi), grab)) grab.copy(bx.c);
    this.drag = { h: { h: 'free' }, q: new THREE.Quaternion(), A: null, start, lift: new Map(start), c: bx.c.clone(), half: bx.hi.clone().sub(bx.lo).multiplyScalar(0.5),
      grab: grab.clone().sub(bx.c), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -grab.y), p0: grab.clone(), x0: e.clientX, y0: e.clientY, sentT: 0, ang: 0, free: !!e.shiftKey };
    this.setHover(null);
    this.rebuild();
    this.dragTo(e.clientX, e.clientY, e);
  },
  startDrag(h, e) {
    const at = h.h === 'move' ? this.attSel() : null;
    if (at) {
      // (an Attachment's Move handles: it moves on its part, its Position in its part's own frame)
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
    for (const id of ids) start.set(id, this.view.get(id));
    const q = this.frame(new THREE.Quaternion()), bx = this.boxIn(ids, q);
    if (!bx) return;
    const A = SD_AX[h.a].clone().applyQuaternion(q);
    // (group: Scale on a Model or several things, evenly, Roblox Studio's; half: the box's half sizes then)
    this.drag = { h, q, A, start, lift: new Map(start), c: bx.c.clone(), half: bx.half.clone(), group: this.groupScale(), x0: e.clientX, y0: e.clientY, sentT: 0, ang: 0,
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
      D.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A.clone(), bx.c);
      const p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(D.plane, new THREE.Vector3());
      D.a0 = p0 ? this.angleOn(p0, D) : 0;
    }
    this.rebuild();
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
      const loc = w.sub(new THREE.Vector3(v[0], v[1], v[2])).applyQuaternion(sdQuat(v, new THREE.Quaternion()).invert());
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
      for (const v of D.start.values()) if (sdIsPart(v)) small = Math.min(small, v[3], v[4], v[5]);
      const k = Math.max((ext + d * h.s * (D.both ? 2 : 1)) / ext, small < Infinity ? 0.02 / small : 0.01, 0.01);
      const at = D.both ? D.c.clone() : D.c.clone().addScaledVector(D.A, -h.s * D.half.getComponent(h.a)), o = new THREE.Vector3();
      for (const [id, v] of D.start) lift.set(id, this.scaledBy(v, k, at, o));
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
    const changed = [...D.lift].filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(D.start.get(id)));
    // (a Model scaled with the handles: its Scale (Properties) goes with it, as Roblox's)
    if (changed.length && D.group && D.k && Math.abs(D.k - 1) > 1e-6) {
      for (const id of this.sel) {
        const g = this.view.get(id);
        if (!sdIsGroup(g) || g.g !== 'm') continue;
        const ng = Object.assign({}, g), sc = sdR((g.sc || 1) * D.k);
        if (sc === 1) delete ng.sc; else ng.sc = sc;
        changed.push([id, ng]);
      }
    }
    if (changed.length && D.h.h === 'rotate' && D.ang) {
      const qr = new THREE.Quaternion().setFromAxisAngle(D.A, D.ang);
      for (const id of this.sel) { const g = this.view.get(id); if (sdIsGroup(g) && g.g === 'm') changed.push([id, this.groupOri(g, qr)]); }
    }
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
      const kids = Inst.kids(v);
      if (kids.some(c => c.c === 'BillboardGui' || c.c === 'PointLight')) {
        n = sdWithProps(n, { k: kids.map(c => {
          if (c.c === 'BillboardGui') return Object.assign({}, c, { sz: c.sz.map(x => sdR(x * k)), off: c.off.map(x => sdR(x * k)) });
          if (c.c === 'PointLight') return Object.assign({}, c, { rg: sdR(clamp(c.rg * k, 0.5, 40)) });
          return c;
        }) });
      }
      return n;
    }
    if (!sdIsSpot(v)) return v;
    o.set(v.x, v.y, v.z).sub(at).multiplyScalar(k).add(at);
    return Object.assign({}, v, { x: sdR(o.x), y: sdR(o.y), z: sdR(o.z) });
  },
  /** a Model's Scale (Properties, Roblox's Model.Scale): what's in it scaled from where it is to k, round its box's middle */
  scaleGroup(id, k) {
    const g = this.view.get(id);
    if (!sdIsGroup(g) || !(k > 0)) return;
    const was = g.sc || 1, by = k / was, ids = this.leaves([id]), bx = this.boxOf(ids);
    if (!bx || Math.abs(by - 1) < 1e-6) return;
    const o = new THREE.Vector3(), ch = ids.map(c => [c, this.scaledBy(this.view.get(c), by, bx.c, o)]), ng = Object.assign({}, g);
    if (sdR(k) === 1) delete ng.sc; else ng.sc = sdR(k);
    ch.push([id, ng]);
    this.put(ch);
  },
  /** a Model's Orientation (Properties, as Roblox Studio's Model has; their ask, 2026-12-21: "model should also have
      Orientation in the properties like roblox studio"): what's in it turned from the way it was to o ([x, y, z] degrees,
      Roblox's order), round the middle of its box */
  orientGroup(id, o) {
    const g = this.view.get(id);
    if (!sdIsGroup(g) || g.g !== 'm' || !Array.isArray(o) || o.length !== 3 || !o.every(Number.isFinite)) return;
    const ids = this.leaves([id]), bx = this.boxOf(ids), was = g.o || [0, 0, 0];
    const qd = instQuat(o).multiply(instQuat(was).invert()), ch = [];
    if (qd.w < 0) { qd.x = -qd.x; qd.y = -qd.y; qd.z = -qd.z; qd.w = -qd.w; }
    const ang = 2 * Math.acos(clamp(qd.w, -1, 1)), s = Math.sqrt(Math.max(0, 1 - qd.w * qd.w));
    if (bx && ang > 1e-6 && s > 1e-9) ch.push(...this.turned(new Map(ids.map(c => [c, this.view.get(c)])), new THREE.Vector3(qd.x / s, qd.y / s, qd.z / s), ang, bx.c));
    const ng = Object.assign({}, g), oo = o.map(x => Math.round(x * 100) / 100);
    if (oo.every(x => x === 0)) delete ng.o; else ng.o = oo;
    ch.push([id, ng]);
    this.put(ch);
  },
  /** a Model (a copy) with its Orientation after it's been turned by qr */
  groupOri(g, qr) {
    const e = new THREE.Euler().setFromQuaternion(qr.clone().multiply(instQuat(g.o || [0, 0, 0])), 'YXZ'), D = 180 / Math.PI;
    const o = [e.x * D, e.y * D, e.z * D].map(x => { const r = Math.round(x * 100) / 100; return Math.abs(r) < 0.005 ? 0 : r; }), ng = Object.assign({}, g);
    if (o.every(x => x === 0)) delete ng.o; else ng.o = o;
    return ng;
  },
  /** a ThumbnailCamera part (a copy) where the camera is now, facing the way it does */
  tcamAtView(v) {
    const C = World.camera, n = v.slice(), e = new THREE.Euler().setFromQuaternion(C.quaternion, 'YXZ'), D = 180 / Math.PI;
    n[0] = sdR(C.position.x); n[1] = sdR(C.position.y); n[2] = sdR(C.position.z);
    return sdWithOri(n, [e.x * D, e.y * D, e.z * D]);
  },
  /** the selected ThumbnailCamera put where the camera is now (Set From View) */
  tcamSet(id) { const v = this.view.get(id); if (sdIsPart(v)) { this.put([[id, this.tcamAtView(v)]]); UI.toast('The ThumbnailCamera is where you\'re looking from now.'); } },
  /** the camera put where a ThumbnailCamera is, looking its way (Look Through): what the map's picture shows */
  tcamLook(id) {
    const v = this.view.get(id);
    if (!sdIsPart(v)) return;
    const e = new THREE.Euler().setFromQuaternion(sdQuat(v, new THREE.Quaternion()), 'YXZ');
    Object.assign(this.cam, { x: v[0], y: v[1], z: v[2], yaw: e.y, pitch: clamp(e.x, -1.55, 1.55) });
    const f = sdProps(v).fov || 70;
    if (World.camera.fov !== f) { this.fovWas = this.fovWas || World.camera.fov; World.camera.fov = f; World.camera.updateProjectionMatrix(); }
    UI.toast('Looking through the ThumbnailCamera: this is the map\'s picture. Move to look round again.');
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
  /** the Attachment selected (in the Explorer): { id (its part), path, v (its part), k (it), pos (where it is), q (its part's turn) }, or null */
  attSel() {
    const ob = this.objNow();
    if (!ob || !ob.kid || ob.kid.c !== 'Attachment' || !sdIsPart(ob.v)) return null;
    const v = this.drag && this.drag.lift && this.drag.lift.get(this.obj.id) || ob.v, q = sdQuat(v, new THREE.Quaternion());
    const f = Inst.find(v, this.obj.path), k = f ? instFull(f.kid) : instFull(ob.kid);
    return { id: this.obj.id, path: this.obj.path.slice(), v, k, q, pos: instAttPos(k, new THREE.Vector3(v[0], v[1], v[2]), q, new THREE.Vector3()) };
  },
  /** the Models and Folders selected, named n */
  renameGroup(n) {
    const ch = this.sel.filter(id => sdIsGroup(this.view.get(id)) && this.view.get(id).n !== n).map(id => [id, Object.assign({}, this.view.get(id), { n })]);
    if (ch.length) this.put(ch);
  },
  /** a Model's or a Folder's Position (Properties: its box's middle) moved to p ([x, y, z], units): all that's in it with it */
  moveGroup(id, axis, to) {
    const ids = this.leaves([id]), bx = this.boxOf(ids);
    if (!bx) return;
    const d = to - bx.c.getComponent(axis);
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
    const qr = new THREE.Quaternion().setFromAxisAngle(SD_AX[a], Math.PI / 2), gs = this.sel.filter(id => sdIsGroup(this.view.get(id)) && this.view.get(id).g === 'm');
    this.put([...this.turned(vals, SD_AX[a], Math.PI / 2, bx.c)].concat(gs.map(id => [id, this.groupOri(this.view.get(id), qr)])));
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
    const ch = [[gid, Object.assign({ g: 'm', n: t.n }, pid && sdIsGroup(this.view.get(pid)) ? { p: pid } : {})]];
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
      else if (kind === 'tcam') v = this.tcamAtView(v);
      else if (kind === 'qpad') {
        // (a new pad linked to a screen no pad has yet, if there's one: the one you'd link it to)
        const used = new Set([...this.view.values()].filter(x => sdIsPart(x) && sdProps(x).cn === 'QueuePad').map(x => sdProps(x).qs));
        const free = [...this.view.values()].find(x => sdIsPart(x) && sdProps(x).cn === 'QueueScreen' && sdProps(x).qi && !used.has(sdProps(x).qi));
        if (free) v = sdWithProps(v, { qs: sdProps(free).qi });
      }
    }
    if (pid && sdIsGroup(this.view.get(pid))) { v = sdWithParent(v, pid); StudioUI.openTo(pid); }
    this.put([[id, v]]);
    this.select([id]);
    if (this.tool === 'select') this.setTool('move');
    Sfx.play('equip', 0.5);
  },
  copy() {
    const ob = this.objNow();
    if (ob) {                         // (an object: pasted into the part or the GUI that's selected then)
      this.clipObj = JSON.parse(JSON.stringify(ob.kid));
      // (several: all of them, pasted together)
      this.clipObjs = (this.objs || []).length ? this.objList().map(x => JSON.parse(JSON.stringify(Inst.find(this.view.get(x.id), x.path).kid))) : null;
      UI.toast(`Copied the ${ob.kid.c}.`);
      return true;
    }
    if (!this.sel.length) return false;
    this.clip = this.copyOf(this.roots());
    this.clipObj = null;
    const n = this.clip.roots.length;
    UI.toast(`Copied ${n} ${n === 1 ? 'thing' : 'things'}.`);
    return true;
  },
  /** these (and what's in the Models and Folders among them): { roots: their ids, list: [[id, value]] } */
  copyOf(roots) {
    const list = this.under(roots, true).map(id => { const v = this.view.get(id); return [id, sdIsPart(v) ? v.slice() : Object.assign({}, v)]; });
    return { roots: roots.slice(), list };
  },
  /** paste: the copies where they were (dup: in the same Model or Folder, as Roblox's Duplicate) or moved over to what the
      screen's middle looks at (in the Workspace). into: a Model's or a Folder's id, the copies in it where they were copied
      (Roblox Studio's Paste Into) */
  paste(dup, into) {
    if (into && !sdIsGroup(this.view.get(into))) into = null;
    if (dup && this.objNow()) { this.dupObj(); return; }
    if (!dup && this.clipObj) {
      // (several copied: each where one would go, all of them selected after, as Roblox Studio's)
      if (this.clipObjs && this.clipObjs.length > 1) {
        const at = this.obj ? { id: this.obj.id, path: this.obj.path.slice() } : null, got = [];
        for (const o of this.clipObjs) { this.pasteObj(o, at); if (this.obj) got.push({ id: this.obj.id, path: this.obj.path.slice() }); }
        if (got.length > 1) this.selectObjs(got, [], false);
      } else this.pasteObj(this.clipObj);
      return;
    }
    const c = dup ? this.copyOf(this.roots()) : this.clip;
    if (!c || !c.list || !c.list.length) return;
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
      }
      else if (sdIsSpot(v)) n = Object.assign({}, v, { x: sdR(v.x + off.x), y: sdR(v.y + off.y), z: sdR(v.z + off.z) });
      else n = Object.assign({}, v);
      const p = sdParent(v);
      if (top.has(old)) { const keep = dup && p && sdIsGroup(this.view.get(p)); n = sdWithParent(n, into || (keep ? p : null)); }
      else if (p) n = sdWithParent(n, ids.get(p) || null);
      return [ids.get(old), n];
    });
    this.put(ch);
    if (into) StudioUI.openTo(into);
    this.select(c.roots.map(id => ids.get(id)));
    if (this.tool === 'select') this.setTool('move');
    Sfx.play('equip', 0.45);
  },
  /** the Explorer's Select Children: what's straight in the Models and Folders selected (a part's objects: its first) */
  selectChildren() {
    const C = this.childMap(), out = [];
    for (const id of this.sel) if (sdIsGroup(this.view.get(id))) out.push(...(C.get(id) || []));
    if (out.length) { this.select(out); return; }
    const one = this.sel.length === 1 ? this.view.get(this.sel[0]) : null, ob = this.objNow();
    const list = ob ? ob.kid.k || [] : one && (sdIsPart(one) || sdIsUi(one)) ? Inst.kids(one) : [];
    if (list.length) this.selectObj(this.sel[0], (ob ? this.obj.path : []).concat(list[0].i));
    else UI.toast('There\'s nothing in it.');
  },
  del() {
    const ob = this.objNow(), more = (this.objs || []).length;
    if (more) {
      // (several objects (and parts) selected: all of them; the deepest first, so each one's path still finds it)
      const list = this.objList().sort((a, b) => b.path.length - a.path.length), vals = new Map(), gone = new Set(this.obj ? [] : this.under(this.sel, true));
      for (const x of list) {
        if (gone.has(x.id)) continue;
        const cur = vals.get(x.id) || this.view.get(x.id), n = Inst.find(cur, x.path) ? Inst.withKid(cur, x.path, () => null) : null;
        if (n) vals.set(x.id, n);
      }
      const ch = [...vals].concat([...gone].map(id => [id, null]));
      if (ch.length) this.put(ch);
      const n = list.length + (this.obj ? 0 : this.roots().length);
      this.obj = null; this.objs = []; this.sel = [];
      Net.send({ t: 'sd_sel', s: [] });
      Sfx.play('click', 0.5);
      StudioUI.render();
      StudioUI.flash(`Deleted ${n}.`);
      return;
    }
    if (ob) {                         // (an object: just it, out of its part or its GUI)
      const o = this.obj, name = ob.kid.n || ob.kid.c;
      this.put([[o.id, Inst.withKid(ob.v, o.path, () => null)]]);
      // (nothing selected after, as Roblox's: Delete again doesn't take its part too)
      this.obj = null; this.sel = [];
      Net.send({ t: 'sd_sel', s: [] });
      Sfx.play('click', 0.5);
      StudioUI.render();
      StudioUI.flash(`Deleted ${name}.`);
      return;
    }
    if (!this.sel.length) return;
    const n = this.roots().length;
    if (!n) { UI.toast('The StarterGui is a service: it can\'t be deleted (what\'s in it can).'); Sfx.play('empty', 0.5); return; }
    this.put(this.under(this.sel, true).map(id => [id, null]));          // (a Model, a Folder: all that's in it too)
    this.sel = [];
    Net.send({ t: 'sd_sel', s: [] });
    Sfx.play('click', 0.5);
    StudioUI.render();
    StudioUI.flash(`Deleted ${n}.`);
  },
  /** F: the camera to what's selected */
  focus() {
    const bx = this.boxOf(this.leaves());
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
    if (ch.length) this.put(ch);
  },

  // ---------------------------------------------------------------- objects in a part (instances.js; their ask, 2026-12-18:
  // "add BillboardGui and SurfaceGui or like proximityprompt and any other like roblox studio"). One is selected in the
  // Explorer: its part with it (so F looks at it, and the others see what you're on); Properties shows the object's
  /** an object selected: in item id (a part, or the StarterGui), path its id and those it's in, outermost first */
  selectObj(id, path) {
    const v = this.view.get(id);
    if (!sdIsPart(v) && !sdIsUi(v)) return;
    this.select([id], false, { id, path });
  },
  /** several objects selected (their ask, 2026-12-22: "the texture or proximityprompt or decal or other things should also be
      able to box select in the explorer like other parts"): list [{ id, path }], the first the one Properties shows; items:
      parts (Models, rigs...) selected with them (then they're what Properties shows). add: to what's selected already */
  selectObjs(list, items, add) {
    const key = o => o.id + '|' + o.path.join('/'), seen = new Set(), all = [];
    for (const o of (add ? this.objList() : []).concat(list)) {
      const v = this.view.get(o.id);
      if (seen.has(key(o)) || !(sdIsPart(v) || sdIsUi(v)) || !Inst.find(v, o.path)) continue;
      seen.add(key(o)); all.push({ id: o.id, path: o.path.slice() });
    }
    const its = (items || []).filter(id => this.view.has(id));
    if (its.length) this.select(add ? [...new Set(this.sel.concat(its))] : its);
    else if (all.length) this.select([all[0].id], false, all[0]);
    else { this.select([]); return; }
    this.objs = its.length ? all : all.slice(1);
    StudioUI.render(true);
  },
  /** Ctrl+click on an object's row: it added to the objects selected, or taken off */
  toggleObj(id, path) {
    const list = this.objList(), i = list.findIndex(o => o.id === id && o.path.join('/') === path.join('/'));
    if (i >= 0) list.splice(i, 1); else list.push({ id, path });
    if (!list.length) { this.select([]); return; }
    this.selectObjs(list, this.obj || !this.sel.length ? [] : this.sel.filter(x => !list.some(o => o.id === x)));
  },
  /** every object selected (the one Properties shows first), each still there */
  objList() {
    const out = [], ob = this.objNow();
    if (ob) out.push({ id: this.obj.id, path: this.obj.path.slice() });
    for (const o of this.objs || []) { const v = this.view.get(o.id); if ((sdIsPart(v) || sdIsUi(v)) && Inst.find(v, o.path)) out.push(o); }
    return out;
  },
  /** the StarterGui: [its id, it], or null (the map hasn't one yet: it's made with its first ScreenGui) */
  starterGui() { for (const [id, v] of this.view) if (sdIsUi(v)) return [id, v]; return null; },
  /** the object selected now: { kid, gui (what it's in, or null), chain, v (its part, or the StarterGui) }; null when none is
      (or it's gone: someone else took it out, or its part) */
  objNow() {
    const o = this.obj;
    if (!o) return null;
    const v = this.view.get(o.id), f = sdIsPart(v) || sdIsUi(v) ? Inst.find(v, o.path) : null;
    if (!f || this.sel.length !== 1 || this.sel[0] !== o.id) { this.obj = null; return null; }
    return Object.assign({ v }, f);
  },
  /** a change to the selected object: fn(its copy) -> it changed */
  editObj(fn) {
    const o = this.obj, v = o && this.view.get(o.id);
    if (!sdIsPart(v) && !sdIsUi(v)) return;
    // (several selected: the change to each of them that's the same class as the one shown, as Roblox Studio's Properties)
    const f0 = Inst.find(v, o.path), c = f0 && f0.kid.c, vals = new Map();
    for (const x of this.objList()) {
      const cur = vals.get(x.id) || this.view.get(x.id), f = Inst.find(cur, x.path);
      if (!f || f.kid.c !== c) continue;
      vals.set(x.id, Inst.withKid(cur, x.path, k => fn(k) || k));
    }
    if (!vals.size) vals.set(o.id, Inst.withKid(v, o.path, k => fn(k) || k));
    const ch = [...vals].filter(([id, n]) => JSON.stringify(n) !== JSON.stringify(this.view.get(id)));
    if (ch.length) this.put(ch);
  },
  /** where an object of class c goes, from what's selected (at: the Explorer's +, { id, path }): { id, path (what it goes in:
      none, the part or the StarterGui itself), name, make (the StarterGui to be made) }, or { no: why it can't }. As Roblox
      Studio's Insert Object: into what's selected if it can hold it, else what that's in, and so on out */
  objTarget(c, at) {
    const S = INST_SCHEMA[c];
    if (!S) return { no: 'No such object.' };
    const t = at || (this.obj ? { id: this.obj.id, path: this.obj.path } : this.sel.length ? { id: this.sel.find(id => sdIsPart(this.view.get(id)) || sdIsUi(this.view.get(id))), path: [] } : null);
    const v = t && t.id && this.view.get(t.id);
    // (a ScreenGui: into the StarterGui, whatever's selected; made with it if the map hasn't one)
    if (S.in.includes('sgui') && (!v || !sdIsUi(v))) { const g = this.starterGui(); return g ? { id: g[0], path: [], name: 'StarterGui' } : { id: null, path: [], name: 'StarterGui', make: true }; }
    if (!sdIsPart(v) && !sdIsUi(v)) {
      return { no: S.t === 'part' ? `Select a part first: a ${c} goes in a part.` : S.t === 'gui' ? `Select a part first: a ${c} goes in a part.`
        : `Select a part with a SurfaceGui or a BillboardGui (or a ScreenGui in the StarterGui) first: a ${c} goes in one.` };
    }
    const root = Inst.rootOf(v), rootName = sdIsPart(v) ? v[10] || 'the part' : 'StarterGui';
    const f = t.path && t.path.length ? Inst.find(v, t.path) : null;
    if (f) for (let d = f.chain.length; d > 0; d--) { const o = f.chain[d - 1]; if (S.in.includes(o.c)) return { id: t.id, path: t.path.slice(0, d), name: o.n || o.c }; }
    if (S.in.includes(root)) return { id: t.id, path: [], name: rootName };
    // (a GUI object or a UI modifier with its part (the StarterGui) selected: in its first GUI)
    const first = Inst.kids(v).find(k => S.in.includes(k.c));
    if (first) return { id: t.id, path: [first.i], name: first.n || first.c };
    return { no: sdIsPart(v) ? `A ${c} goes in a SurfaceGui or a BillboardGui, or in a GUI object in one: insert one in ${rootName} first.`
      : `A ${c} goes in a ScreenGui (or a GUI object in one): insert a ScreenGui in the StarterGui first.` };
  },
  /** a new object of class c (at: where, from the Explorer's +; else what's selected), selected */
  insertObj(c, at) {
    const t = this.objTarget(c, at);
    if (t.no) { UI.toast(t.no); Sfx.play('empty', 0.5); return; }
    const v = t.id ? this.view.get(t.id) : null, screen = t.make || sdIsUi(v);
    this.putObj(t, Inst.make(c, sdIsPart(v) ? v : null, screen), `Inserted ${/^[AEIOU]/.test(c) ? 'an' : 'a'} ${c} in ${t.name}.`);
  },
  /** o (a copy, given new ids) into t (objTarget's), selected */
  putObj(t, o, said) {
    if (t.make) {
      const id = sdNewId();
      this.put([[id, { u: 'sgui', k: [o] }]]);
      this.selectObj(id, [o.i]);
      StudioUI.out(said); Sfx.play('equip', 0.45);
      return;
    }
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
    const g = this.starterGui();
    let id;
    if (g) {
      const n = Inst.withAdded(g[1], [], sg);
      if (!n) { UI.toast(`That's full: ${INST_MAX} objects in one thing, ${INST_ALL} in the StarterGui at most.`); Sfx.play('empty', 0.5); return; }
      id = g[0]; this.put([[id, n]]);
    } else { id = sdNewId(); this.put([[id, { u: 'sgui', k: [sg] }]]); }
    this.selectObj(id, [sg.i, o.i]);
    StudioUI.out(`Inserted a ${c} in a new ScreenGui in the StarterGui (on every player's screen).`);
    Sfx.play('equip', 0.45);
  },
  /** an object copied (Ctrl+C), pasted (Ctrl+V) into what's selected (or what that's in) */
  pasteObj(src, at) {
    const t = this.objTarget(src.c, at);
    if (t.no) { UI.toast(t.no); Sfx.play('empty', 0.5); return; }
    this.putObj(t, instFresh(src), `Pasted a ${src.c} in ${t.name}.`);
  },
  /** Ctrl+D on an object: a copy of it beside it */
  dupObj() {
    const ob = this.objNow();
    if (!ob) return;
    if ((this.objs || []).length) {
      // (several: each beside itself)
      const got = [];
      for (const x of this.objList()) { const v = this.view.get(x.id), f = Inst.find(v, x.path); if (f) { this.putObj({ id: x.id, path: x.path.slice(0, -1), name: 'it' }, instFresh(f.kid), `Duplicated the ${f.kid.c}.`); if (this.obj) got.push({ id: this.obj.id, path: this.obj.path.slice() }); } }
      if (got.length > 1) this.selectObjs(got, [], false);
      return;
    }
    const o = this.obj;
    this.putObj({ id: o.id, path: o.path.slice(0, -1), name: ob.gui ? ob.gui.n || ob.gui.c : sdIsPart(ob.v) ? ob.v[10] || 'the part' : 'StarterGui' }, instFresh(ob.kid), `Duplicated the ${ob.kid.c}.`);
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
    if (this.testing) {
      // (Esc: the browser lets the mouse go; with it free, the test stops. Never the game's own Esc menu)
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!Input.locked) this.stopTest(); }
      return;
    }
    if (typing) return;
    this.keys.add(e.code);
    const ctl = e.ctrlKey || e.metaKey;
    const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === 'Escape') { done(); if (StudioUI.closeMenus()) return; if (this.sel.length) this.select([]); return; }
    if (ctl && e.code === 'KeyZ') { done(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (ctl && e.code === 'KeyY') { done(); this.redo(); return; }
    if (ctl && e.code === 'KeyC') { done(); this.copy(); return; }
    if (ctl && e.code === 'KeyX') { done(); if (this.copy()) this.del(); return; }
    if (ctl && e.code === 'KeyV') { done(); if (e.shiftKey) StudioUI.act('pinto'); else this.paste(false); return; }      // (Ctrl+Shift+V: Paste Into, Roblox Studio's)
    if (e.code === 'F2') { done(); StudioUI.rename(); return; }
    if (ctl && e.code === 'KeyD') { done(); this.paste(true); return; }
    if (ctl && e.code === 'KeyR') { done(); this.turnSel(1); return; }
    if (ctl && e.code === 'KeyT') { done(); this.turnSel(0); return; }
    if (ctl && e.code === 'KeyL') { done(); this.setLocal(!this.local); Sfx.play('click', 0.4); return; }
    // (Roblox Studio's: Ctrl+G a Model, Ctrl+Alt+G a Folder, Ctrl+U ungroup)
    if (ctl && e.code === 'KeyG') { done(); this.group(e.altKey ? 'f' : 'm'); return; }
    if (ctl && e.code === 'KeyU') { done(); this.ungroup(); return; }
    if (ctl && e.code === 'KeyA') { done(); this.select([...this.view.keys()]); return; }
    const tools = { Digit1: 'select', Digit2: 'move', Digit3: 'scale', Digit4: 'rotate' };
    if (tools[e.code]) { done(); this.setTool(tools[e.code]); return; }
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
    if (others.some(g => g.k === 'drag' || g.k === 'two')) { f.k = 'none'; F.set(f.id, f); return; }
    const free = others.filter(g => g.k === 'tap' || g.k === 'look' || g.k === 'box');
    if (free.length) {
      const g = free[0];
      if (g.k === 'box') StudioUI.marquee(null);
      g.k = 'two'; f.k = 'two';
      F.set(f.id, f);
      this.pinch = { d: Math.hypot(f.x - g.x, f.y - g.y), mx: (f.x + g.x) / 2, my: (f.y + g.y) / 2 };
      return;
    }
    const h = this.pickHandle(e.clientX, e.clientY);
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
    else if (f.k === 'stick') { this.tStick = null; this.stickV.x = this.stickV.y = 0; StudioUI.drawStick(null); }
    else if (f.k === 'box') { StudioUI.marquee(null); if (e.type !== 'pointercancel') this.boxSelect(f.x0, f.y0, f.x, f.y, this.tMulti); }
    else if ((f.k === 'tap' || f.k === 'tapStick') && e.type !== 'pointercancel' && performance.now() - f.t0 < 600) this.tap(f.x, f.y);
    if (f.k === 'two') { for (const g of this.fingers.values()) if (g.k === 'two') g.k = 'none'; this.pinch = null; }
  },
  /** a tap: what's under it selected (Multi on: added or taken off, as Shift); a second tap on it soon after looks at it (F) */
  tap(x, y) {
    const id = this.pick(x, y), now = performance.now(), L = this.lastTap;
    if (id && L && L.id === id && now - L.t < 380) { this.lastTap = null; this.select([this.topOf(id)]); this.focus(); Sfx.play('click', 0.3); return; }
    this.lastTap = { id, t: now };
    if (id) this.select([this.topOf(id)], this.tMulti); else if (!this.tMulti) this.select([]);
    Sfx.play('click', 0.25);
  },
  /** the joystick's corner: the game's own (mobile.js; on the right with Settings' left-handed layout) */
  inStickZone(x, y) { return Mobile.inStickZone(x / innerWidth, y / innerHeight); },
  /** every finger let go (in, out, a test) */
  tLetGo() {
    if (this.drag) this.endDrag();
    this.fingers.clear(); this.tStick = null; this.stickV.x = this.stickV.y = 0; this.tUpDown = 0; this.pinch = null;
    StudioUI.drawStick(null); StudioUI.marquee(null);
  },

  // ---------------------------------------------------------------- Test: walk it as a player
  test() {
    if (this.testing) return;
    const { p } = this.aimPoint(), pl = G.player;
    this.tLetGo();
    this.testing = true;
    this.camSaved = Object.assign({}, this.cam);
    this.select([]);
    this.giz.visible = false;
    this.dropRigs();
    const d = this.def();
    World.setBoxes(d.boxes, false);
    this.dirty = false;
    Rigs.spawn(d);                      // (its Rigs, to shoot at: rigs.js)
    pl.team = 'range';
    pl.setUnarmed(false);
    pl.setLoadout(Settings.data.loadout.slice());
    pl.spawn({ x: p.x, y: p.y + 0.1, z: p.z, yaw: this.cam.yaw });
    G.cam.mode = 'fp'; G.cam.yaw = this.cam.yaw; G.cam.pitch = 0;
    UI.setHud('combat');
    UI.renderHotbar(); UI.onWeaponChanged();
    if (this.overlay) this.overlay.visible = false;
    StudioUI.testing(true);
    Input.lock();
    Chat.system(this.touchUi() ? 'Testing the map: the game\'s touch controls; Stop (at the top) to go back to editing.'
      : 'Testing the map: click to look round, Esc then Stop (or Esc again) to go back to editing.');
  },
  updateTest(dt) {
    const p = G.player;
    PlayerCtl.update(dt);
    p.update(dt, false);
    if (!p.alive && p.deadT > 1.2) { const s = this.camSaved; p.spawn({ x: s.x, y: 0, z: s.z, yaw: s.yaw }); }
    Rigs.update(dt);
    Inst.tickUi(dt, p);                 // (the map's ProximityPrompts work in a test: instances.js)
    for (const a of G.agents) if (a !== p) a.animate(dt, true);
    p.animate(dt, PlayerCtl.showBody());
    PlayerCtl.placeCamera(dt);
  },
  stopTest(quiet) {
    if (!this.testing) return;
    this.testing = false;
    Inst.stop();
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
