/* =====================================================================
   maps.js — the lobby and the arenas. Every solid is a box, or a ramp:
   [x, yCenter, z, sizeX, sizeY, sizeZ, color, kind, collide, ramp]
   kind: 'tile' (big panels) | 'stud' | 'smooth' | 'ceil' (roof slabs: plain,
         cast no shadow) | 'neon' | 'ceilLight' (neon on a ceiling: no shadow
         either) | 'glass' (no shadow)
   ramp: the side a ramp rises toward: '+x' | '-x' | '+z' | '-z'
   ===================================================================== */
'use strict';

/** box from the ground (or y0) up */
function B(x, z, sx, sz, h, color, y0, kind, collide) {
  const b = y0 || 0;
  return [x, b + h / 2, z, sx, h, sz, color, kind || 'stud', collide !== false];
}
/** decoration: nothing collides with it */
function D(x, z, sx, sz, h, color, y0, kind) { return B(x, z, sx, sz, h, color, y0, kind || 'smooth', false); }
/** one of Roblox Studio's objects (instances.js): its properties at their defaults but those given; a GUI's kids */
function OBJ(c, o, kids) { const x = Object.assign(Inst.make(c), o || {}); if (kids) x.k = kids; return x; }
/** part b named, with objects in it (its 13th entry's k: instances.js) and other properties (props: Transparency t...) */
function withObjs(b, name, kids, props) {
  b[9] = b[9] || 0; b[10] = name || ''; b[11] = 0;
  b[12] = Object.assign({}, props || {}, kids ? { k: kids } : {});
  return b;
}
/** a sign as the lobby's were drawn in code till 2026-12-18 (a dark plate, a stripe of col along its top and bottom, the
    words, a line under them in col), made of parts and objects so the Map Studio edits it (their ask: "so I can edit the
    lobby"): a thin part against a wall (x, z: where its face is; face: the way it looks, a SurfaceGui's F B R L), the rest
    its SurfaceGui (glowing: Light Influence 0, as the old ones did) */
function signPart(name, x, y, z, w, h, face, col, text, sub) {
  const n = INST_FACES[face].n, t = 0.06, alongZ = n[0] !== 0, px = h * 100, r3 = v => Math.round(v * 1000) / 1000;
  const part = [x - n[0] * t / 2, y, z - n[2] * t / 2, alongZ ? t : w, h, alongZ ? w : t, '#151a24', 'smooth', false, 0];
  return withObjs(part, name, [OBJ('SurfaceGui', { face }, [
    OBJ('Frame', { n: 'Plate', bg: '#151a24' }),
    OBJ('Frame', { n: 'Top', bg: col, size: [1, r3(6 / px)] }),
    OBJ('Frame', { n: 'Bottom', bg: col, pos: [0, r3(1 - 12 / px)], size: [1, r3(12 / px)] }),
    OBJ('TextLabel', { n: 'Title', t: text, bt: 1, pos: [0, 0.146], size: [1, 0.509] }),
    OBJ('TextLabel', { n: 'Under', t: sub, tc: col, f: 'inter', bt: 1, pos: [0, 0.657], size: [1, 0.206] })
  ])]);
}
/** a ramp from y0 up h, rising toward `rise` */
function RAMP(x, z, sx, sz, h, rise, color, y0, kind) { const b = y0 || 0; return [x, b + h / 2, z, sx, h, sz, color, kind || 'tile', true, rise]; }
const flipRise = r => (r[0] === '+' ? '-' : '+') + r[1];
/** the same pieces turned half way round the middle: the other team's side */
function rot180(list) { return list.map(b => { const c = b.slice(); c[0] = -b[0]; c[2] = -b[2]; if (b[9]) c[9] = flipRise(b[9]); return c; }); }
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
/** a straight wall (along x, or along z) with holes: [offset from its middle, width, bottom, top] */
function holed(x, z, len, alongZ, h, thick, holes, col, kind, y0) {
  const out = [], base = alongZ ? z : x, yb = y0 || 0, k = kind || 'tile';
  const seg = (c, l, y, hh) => { if (l > 0.01 && hh > 0.01) out.push(alongZ ? B(x, c, thick, l, hh, col, yb + y, k) : B(c, z, l, thick, hh, col, yb + y, k)); };
  let at = -len / 2;
  for (const [o, w, bot, top] of holes.slice().sort((a, b) => a[0] - b[0])) {
    seg(base + (at + o - w / 2) / 2, o - w / 2 - at, 0, h);
    seg(base + o, w, 0, bot);
    seg(base + o, w, top, h - top);
    at = o + w / 2;
  }
  seg(base + (at + len / 2) / 2, len / 2 - at, 0, h);
  return out;
}
function perimeter(hx, hz, h, color, trim) {
  const t = 2;
  const out = [
    B(0, -hz - t / 2, hx * 2 + t * 2, t, h, color), B(0, hz + t / 2, hx * 2 + t * 2, t, h, color),
    B(-hx - t / 2, 0, t, hz * 2, h, color), B(hx + t / 2, 0, t, hz * 2, h, color)
  ];
  if (trim) {
    out.push(B(0, -hz - t / 2, hx * 2 + t * 2, t + 0.1, 0.35, trim, h, 'smooth', false), B(0, hz + t / 2, hx * 2 + t * 2, t + 0.1, 0.35, trim, h, 'smooth', false),
      B(-hx - t / 2, 0, t + 0.1, hz * 2, 0.35, trim, h, 'smooth', false), B(hx + t / 2, 0, t + 0.1, hz * 2, 0.35, trim, h, 'smooth', false));
  }
  return out;
}
function tree(x, z, s, y0) {
  s = s || 1; const y = y0 || 0;
  return [B(x, z, 0.7 * s, 0.7 * s, 2.6 * s, '#7a5230', y, 'smooth'),
    B(x, z, 3.2 * s, 3.2 * s, 2.4 * s, '#3f9b4b', y + 2.2 * s, 'smooth'),
    B(x, z, 2.2 * s, 2.2 * s, 1.4 * s, '#4fb35b', y + 4.5 * s, 'smooth')];
}
function teamSpawns(z, yaw, count, spread, y) {
  const out = [];
  for (let i = 0; i < count; i++) out.push({ x: (i - (count - 1) / 2) * (spread || 3.4), y: y || 0, z, yaw });
  return out;
}
const faceCentre = (x, z) => Math.atan2(x, z);
/** [x, z, y, yaw]: facing the middle unless a yaw is given */
function spots(list) { return list.map(([x, z, y, yaw]) => ({ x, z, y: y || 0, yaw: yaw !== undefined ? yaw : faceCentre(x, z) })); }

// ============================================================ LOBBY
/* An indoor hub (2026-12-07, their screenshots of a hall with queue bays; the look is ours).
   You spawn in the main hall facing the queue hall: it runs north with a bay per station on
   each side (two pads, or one shared FFA pad, and a screen over each pad). West: the avatar
   booth. East: the door to the shooting range. Everything casts a shadow (2026-12-08, they
   asked for that), the roof slabs too (2026-12-14, theirs: "lobby's any roof should also have
   shadow"; they hadn't, so the sun lit the floor under them: theme.roofShadow), but not the
   lights on them. */
const PAD_COLORS = ['#3d8bff', '#ff5a52', '#41d67a'];      // (a side's pad: blue, red, and green for three sides)
const FFA_COLOR = '#c084fc';
const LOBBY_HALL = { half: 7, z0: -18, z1: -106, h: 10 };       // the queue hall: |x| < 7 (a bay every 20 down it, each side)
// (FFA isn't one: it's a server of its own, ffa.js. Their ask, 2026-12-14: "it can't appear in the lobby")
// 4v4, 5v5, and three sides: 1v1v1, 2v2v2 (their ask, 2026-12-16), further down the hall
const QUEUE_STATIONS = [
  { id: '1v1', label: '1v1', teams: [1, 1], side: -1, z: -30 },
  { id: '2v2', label: '2v2', teams: [2, 2], side: 1, z: -30 },
  { id: '3v3', label: '3v3', teams: [3, 3], side: -1, z: -50 },
  { id: '4v4', label: '4v4', teams: [4, 4], side: 1, z: -50 },
  { id: '5v5', label: '5v5', teams: [5, 5], side: -1, z: -70 },
  { id: '1v1v1', label: '1v1v1', teams: [1, 1, 1], side: 1, z: -70 },
  { id: '2v2v2', label: '2v2v2', teams: [2, 2, 2], side: -1, z: -90 }
];
/** every mode that has matches of its own, for the maps each may be played on (MAPS.forMode) */
const MODE_IDS = QUEUE_STATIONS.map(s => s.id).concat('ffa');
/** the FFA server's matches (ffa.js): as a station to Match, with as many as are in it */
const FFA_STATION = { id: 'ffa', label: 'FFA', teams: [12], ffa: true };
const stationOf = id => (id === 'ffa' ? FFA_STATION : QUEUE_STATIONS.find(s => s.id === id));
for (const st of QUEUE_STATIONS) {
  st.x = st.side * 12.6;                     // the pads' line, inside the bay
  // (two sides: a pad each side of the bay's middle; three: one more in the middle, all a little smaller)
  const three = st.teams.length === 3;
  st.pads = st.ffa
    ? [{ x: st.x, z: st.z, half: 3.0, color: FFA_COLOR, team: 0 }]
    : st.teams.map((n, i) => ({ x: st.x, z: st.z + (three ? (i - 1) * 5.4 : i ? 3.7 : -3.7), half: three ? 2.0 : 2.3, color: PAD_COLORS[i], team: i }));
  st.pads.forEach((p, i) => { p.size = st.teams[i]; });
}
const LOBBY_KIOSK = { x: -29, z: 2 };       // avatar booth (west)
const RANGE_PORTAL = { x: 24, z: 2 };       // the door to the shooting range (east): walk through it

/** the lobby's way into the Shooting Range (east), as parts: an alcove (sides, a back, a lit ceiling), a glowing portal
    of glass, neon round the doorway and on the floor, and the Range Door: an invisible part with a ProximityPrompt whose
    Trigger is walking into it (its Action: the range). Its doorway at x (it opens toward -x, you walk in toward +x).
    In the Map Studio they're one Model, "Shooting Range Entrance" (their ask, 2026-12-21: "add lobby's shooting range
    entrance as a part like default part"; studio.js SD_INSERT's Range Entrance puts one in any map). g: the Model they
    make there (studio.js initFrom) */
function rangeEntrance(x, z) {
  const wall2 = '#d5dae1', dark = '#2a303b', ceil = '#c3c8d0', cyan = '#47c6ff', G = 'Shooting Range Entrance';
  const out = [
    B(x + 2.5, z - 3.5, 4, 1, 8, wall2, 0, 'tile'), B(x + 2.5, z + 3.5, 4, 1, 8, wall2, 0, 'tile'), B(x + 4.8, z, 1, 8, 8, dark, 0, 'tile'),
    B(x + 2.5, z, 4, 8, 0.4, ceil, 7.5, 'ceil', false),
    B(x + 3.2, z, 0.3, 6, 7.5, cyan, 0, 'glass', false),
    D(x - 0.6, z - 3.1, 0.15, 0.25, 7.5, cyan, 0, 'neon'), D(x - 0.6, z + 3.1, 0.15, 0.25, 7.5, cyan, 0, 'neon'), D(x - 0.6, z, 0.15, 6.4, 0.25, cyan, 7.5, 'neon'),
    D(x - 1.2, z, 0.2, 6, 0.05, cyan, 0, 'neon')
  ];
  const names = ['Entrance Side', 'Entrance Side', 'Entrance Back', 'Entrance Ceiling', 'Range Portal', 'Doorway Light', 'Doorway Light', 'Doorway Light', 'Floor Light'];
  out.forEach((p, i) => withObjs(p, names[i], null, { g: G }));
  // (walked into: the range. Where the old door's line was, a step into the doorway)
  // (a RangeDoor (their ask, 2026-12-21: "a new type of part like ClassName == RangeDoor"): walked into, the Shooting Range.
  // instances.js; it was an invisible part with a ProximityPrompt that went off as it was touched)
  out.push(withObjs([x + 1.6, 1.5, z, 4.2, 3, 5.2, cyan, 'smooth', false, 0], 'Range Door', null, { t: 1, cs: 0, g: G, cn: 'RangeDoor' }));
  return out;
}

function buildLobby() {
  const b = [];
  const floor = '#cdd2d9', floorHall = '#4a515d', wall = '#e6e9ee', wall2 = '#d5dae1', dark = '#2a303b', frame = '#3a4150',
    ceil = '#c3c8d0', yellow = '#ffd24a', cyan = '#47c6ff', light = '#eef6ff';
  // ---- main hall: x -24..24, z -18..22, 14 high, a skylight over the middle
  b.push(B(0, 2, 48, 40, 0.04, floor, 0, 'tile', false));
  b.push(...holed(0, -18.5, 50, false, 14, 1, [[0, 14, 0, LOBBY_HALL.h]], wall, 'tile'));      // north: into the queue hall
  b.push(B(0, 22.5, 50, 1, 14, wall, 0, 'tile'));
  b.push(...holed(-24.5, 2, 41, true, 14, 1, [[0, 12, 0, 7]], wall, 'tile'));                    // west: the avatar booth
  b.push(...holed(24.5, 2, 41, true, 14, 1, [[0, 6, 0, 7.5]], wall, 'tile'));                    // east: the range door
  b.push(B(0, -12.5, 50, 13, 0.6, ceil, 14, 'ceil', false), B(0, 16.5, 50, 13, 0.6, ceil, 14, 'ceil', false),
    B(-16.5, 2, 17, 16, 0.6, ceil, 14, 'ceil', false), B(16.5, 2, 17, 16, 0.6, ceil, 14, 'ceil', false));
  b.push(D(0, -6, 16.4, 0.3, 0.2, light, 13.8, 'ceilLight'), D(0, 10, 16.4, 0.3, 0.2, light, 13.8, 'ceilLight'),
    D(-8, 2, 0.3, 16, 0.2, light, 13.8, 'ceilLight'), D(8, 2, 0.3, 16, 0.2, light, 13.8, 'ceilLight'));
  // pillars along the walls, a dark band and a light strip round the room
  for (const x of [-23.3, 23.3]) for (const z of [-17.3, -9, 13, 21.3]) b.push(B(x, z, 1.4, 1.4, 14, wall2, 0, 'tile'));
  for (const x of [-17, -11, 11, 17]) b.push(B(x, -17.3, 1.4, 1.4, 14, wall2, 0, 'tile'), B(x, 21.3, 1.4, 1.4, 14, wall2, 0, 'tile'));
  for (const [x, z, sx, sz] of [[-15.5, -17.9, 17, 0.2], [15.5, -17.9, 17, 0.2], [0, 21.9, 48, 0.2], [-23.9, -11, 0.2, 14], [-23.9, 15, 0.2, 14], [23.9, -9.5, 0.2, 17], [23.9, 13.5, 0.2, 17]]) {
    b.push(D(x, z, sx, sz, 0.7, frame, 0, 'smooth'), D(x, z, sx, sz, 0.12, cyan, 3.6, 'neon'));
  }
  // the dais in the middle: an eight-sided step with a light ring (the game's title floats over it: its BillboardGui)
  b.push(B(0, 2, 10, 5, 0.4, wall2, 0, 'tile'), B(0, 2, 5, 10, 0.4, wall2, 0, 'tile'));
  b.push(withObjs(B(0, 2, 8.4, 8.4, 0.4, wall2, 0, 'tile'), 'Dais', [OBJ('BillboardGui', { n: 'Title', sz: [12.8, 2.6], off: [0, 7, 0] },
    [OBJ('TextLabel', { t: GAME_TITLE, tc: '#ffd24a', sc: '#1b2030', st: 0, bt: 1 })])]));
  // the signs over the ways out of the hall: the queue hall's (north), the avatar booth's (west), the range's (east)
  b.push(signPart('Play Sign', 0, 11.9, -17.94, 7, 2.2, 'B', '#ffd24a', 'PLAY', 'queue for a match'));
  b.push(signPart('Avatar Sign', -23.94, 9.2, LOBBY_KIOSK.z, 6, 1.9, 'R', '#ffb02e', 'AVATAR', 'press E inside'));
  b.push(signPart('Range Sign', 23.94, 9.4, RANGE_PORTAL.z, 8, 1.9, 'L', '#47c6ff', 'SHOOTING RANGE', 'walk in to try every weapon'));
  for (const [x, z, sx, sz] of [[0, -1.2, 6.6, 0.22], [0, 5.2, 6.6, 0.22], [-3.2, 2, 0.22, 6.6], [3.2, 2, 0.22, 6.6]]) b.push(D(x, z, sx, sz, 0.03, yellow, 0.4, 'neon'));
  b.push(D(0, 2, 2.4, 2.4, 0.03, cyan, 0.4, 'neon'));
  // ---- the queue hall: a dark walkway with light lines, bays left and right
  const H = LOBBY_HALL, zc = (H.z0 + H.z1) / 2, len = H.z0 - H.z1;
  b.push(B(0, zc, 14, len, 0.05, floorHall, 0, 'tile', false));
  b.push(D(-6.4, zc, 0.28, len, 0.07, yellow, 0, 'neon'), D(6.4, zc, 0.28, len, 0.07, cyan, 0, 'neon'));
  for (let z = H.z0 - 4; z > H.z1 + 2; z -= 8) b.push(D(0, z, 2.6, 0.5, 0.06, '#6b7380', 0, 'smooth'), D(0, z - 1, 1.4, 0.5, 0.06, '#6b7380', 0, 'smooth'));
  // (a doorway in each side's wall only where that side has a bay: the east one at -50 was FFA's, 2026-12-14)
  const bayHoles = sx => QUEUE_STATIONS.filter(s => s.side === sx).map(s => [s.z - zc, 16, 0, 7.5]);
  for (const sx of [-1, 1]) b.push(...holed(sx * 7.5, zc, len, true, H.h, 1, bayHoles(sx), wall, 'tile'));
  b.push(B(0, H.z1 - 0.5, 16, 1, H.h, wall, 0, 'tile'));
  // open to the sky (2026-12-08, their call: the sun under a roof made no sense): beams across
  // the top, each with a light strip under it
  for (let z = H.z0 - 3; z > H.z1; z -= 6) b.push(D(0, z, 15, 0.6, 0.8, frame, H.h - 0.8, 'smooth'), D(0, z, 12, 0.22, 0.06, light, H.h - 0.86, 'neon'));
  // bays: back wall, side walls, a lower ceiling with a light, a darker floor; the pads
  for (const st of QUEUE_STATIONS) {
    const s = st.side, cx = s * 12.75;
    b.push(B(s * 18.5, st.z, 1, 18, 7.5, wall2, 0, 'tile'));
    b.push(B(cx, st.z - 8.5, 11, 1, 7.5, wall, 0, 'tile'), B(cx, st.z + 8.5, 11, 1, 7.5, wall, 0, 'tile'));
    b.push(B(cx, st.z, 11, 18, 0.5, ceil, 7.5, 'ceil', false), D(cx, st.z, 6, 0.3, 0.1, light, 7.4, 'ceilLight'));
    b.push(B(cx, st.z, 10.5, 16, 0.05, '#3f4652', 0, 'tile', false));
    b.push(D(s * 7.8, st.z, 0.3, 16, 0.06, st.ffa ? FFA_COLOR : yellow, 0, 'neon'));
    // (the bay's pads and screens are parts since 2026-12-21 (their ask: "add QueuePad in the map studio and the queue screen
    // which creator can link the queue pad to the screen and adjust the gamemode"): each pad's middle a QueuePad (its
    // GameMode, its Team, the QueueScreen it's linked to), each screen a QueueScreen on the bay's back wall; the bay's sign a
    // sign part over it. All of a bay's in a Model, "<mode> Queue". lobby.js plays them; one with none: the old ones)
    const G = st.label + ' Queue', face = s > 0 ? 'L' : 'R', inG = p => { p[12] = Object.assign(p[12] || {}, { g: G }); return p; };
    b.push(inG(signPart(st.label + ' Sign', s * 6.95, 8.75, st.z, 5.6, 1.9, face, st.ffa ? FFA_COLOR : '#ffd24a', st.label,
      st.teams.reduce((a, n) => a + n, 0) + ' PLAYERS' + (st.teams.length > 2 ? ' · 3 TEAMS' : ''))));
    for (const p of st.pads) {
      const w = p.half * 2, side = 'ABC'[p.team], qi = (st.id + side).toLowerCase();
      b.push(inG(withObjs(B(p.x, p.z, w + 0.8, w + 0.8, 0.26, dark, 0, 'smooth'), 'Pad Base')));
      b.push(inG(withObjs(D(p.x, p.z, w, w, 0.3, p.color, 0, 'neon'), 'Pad Glow')));
      b.push(inG(withObjs(B(p.x, p.z, w - 0.5, w - 0.5, 0.32, shade(p.color, 0.35), 0, 'smooth'), `Team ${side} Pad`, null, { cn: 'QueuePad', qm: st.id, qt: p.team, qs: qi })));
      b.push(inG(withObjs(D(p.x, p.z, 1.2, 1.2, 0.02, p.color, 0.32, 'neon'), 'Pad Light')));
      // (its screen: where the old one hung, over the pad on the back wall, its face toward the hall)
      b.push(inG(withObjs([s * 17.97, 4.0, p.z, 0.06, 4.4, 4.4, '#0c1526', 'smooth', false, 0], `Team ${side} Screen`, null, { cn: 'QueueScreen', qi, qf: face, cs: 0 })));
    }
  }
  // the space between the bays (behind the hall wall) is solid
  for (const s of [-1, 1]) for (let z = -40; z > H.z1 + 10; z -= 20) b.push(B(s * 12.75, z, 11, 3, 7.5, wall, 0, 'tile'));
  // ---- avatar booth (west): a small room with a stand in the middle
  const k = LOBBY_KIOSK;
  b.push(B(-33.5, k.z, 1, 13, 7, wall2, 0, 'tile'), B(-28.75, k.z - 6.5, 9.5, 1, 7, wall, 0, 'tile'), B(-28.75, k.z + 6.5, 9.5, 1, 7, wall, 0, 'tile'));
  b.push(B(-28.75, k.z, 10, 14, 0.4, ceil, 7, 'ceil', false), D(-28.75, k.z, 0.3, 8, 0.1, light, 6.9, 'ceilLight'));
  b.push(B(-28.75, k.z, 9, 12, 0.05, '#3f4652', 0, 'tile', false));
  // (the stand's ProximityPrompt: E, the website's Avatar Editor. Its reach as the old booth's was: the hall side of the
  // doorway on)
  b.push(withObjs(B(k.x, k.z, 3.2, 3.2, 0.35, dark, 0, 'smooth'), 'Avatar Stand',
    [OBJ('ProximityPrompt', { at: 'Avatar Editor', ot: 'on the website', act: 'avatar', dist: 5.5 })]));
  b.push(D(k.x, k.z, 3.5, 3.5, 0.06, '#ffb02e', 0, 'neon'));
  b.push(D(-24.3, k.z, 0.2, 12.4, 0.3, '#ffb02e', 7, 'neon'));
  // ---- the range door (east): a lit doorway into a glowing portal (one Model in the Map Studio: rangeEntrance)
  b.push(...rangeEntrance(RANGE_PORTAL.x, RANGE_PORTAL.z));
  // ---- crates, benches, planters
  const crate = (x, z, s, y) => [B(x, z, s, s, s, '#a8743f', y || 0, 'smooth'), D(x, z, s + 0.06, 0.16, s + 0.04, '#7b5129', y || 0), D(x, z, 0.16, s + 0.06, s + 0.04, '#7b5129', y || 0)];
  const ammo = (x, z, alongZ) => [B(x, z, alongZ ? 1.3 : 2.4, alongZ ? 2.4 : 1.3, 1.1, '#4f7a3f', 0, 'smooth'), D(x, z, alongZ ? 1.36 : 2.0, alongZ ? 2.0 : 1.36, 0.16, '#33502a', 0.9)];
  b.push(...crate(-20.5, 18.5, 2), ...crate(-18, 19, 1.5), ...crate(-20.3, 18.6, 1.4, 2), ...ammo(-16.5, 19.6, false));
  b.push(...crate(20.5, -14.5, 2), ...crate(20.6, -12, 1.5), ...ammo(17.6, -15.4, false));
  b.push(...crate(-20.5, -14.5, 1.8), ...ammo(-20.6, -11.6, true));
  for (const x of [-8, 0, 8]) b.push(B(x, 20.2, 4, 1.2, 0.8, frame, 0, 'smooth'), B(x, 20.9, 4, 0.3, 1.8, frame, 0, 'smooth'));
  for (const [x, z] of [[-14, 18], [14, 18], [-20, -2], [20, 9]]) b.push(B(x, z, 1.8, 1.8, 0.9, wall2, 0, 'tile'), D(x, z, 1.5, 1.5, 1.2, '#3f9b4b', 0.9), D(x, z, 1.0, 1.0, 0.7, '#4fb35b', 2.1));
  return {
    id: 'lobby', name: 'Lobby', size: [72, 216], boxes: b,
    theme: { skyTop: '#4a9cff', skyHorizon: '#cfe8ff', ground: '#9aa3ad', fogNear: 120, fogFar: 260, hemi: 0.8, sun: 1.7, hemiGround: '#e2e5ea', roofShadow: true },
    spawn: { x: 0, y: 0, z: 14, yaw: 0 },
    wander: [[0, 12], [-10, 8], [10, 8], [-14, -8], [14, -8], [-16, 14], [16, 14], [0, -10], [-9, 2], [9, 2],
      [0, -26], [0, -36], [0, -46], [0, -56], [-3, -42], [3, -32], [0, -66], [0, -76], [0, -86], [0, -96], [3, -72], [-3, -84]],
    door: { z: H.z0, half: 5 }       // the way between the main hall and the queue hall (lobby walkers go through it)
  };
}

// ============================================================ SHOOTING RANGE
function buildRange() {
  const boxes = [];
  const W = 22, L = 80, fire = 62;
  boxes.push(B(0, 0, W * 2, L * 2, 0.04, '#cfd5de', 0, 'stud', false));
  // a band every 12.5 units (25 studs) from the firing line, with a line at each mark
  for (let i = 0; i < 9; i++) {
    const z0 = fire - i * 12.5, z1 = z0 - 12.5;
    boxes.push(B(0, (z0 + z1) / 2, W * 2, 12.5, 0.06, i % 2 ? '#c2c9d3' : '#d8dee6', 0, 'stud', false));
    boxes.push(B(0, z1, W * 2, 0.22, 0.08, '#ffb02e', 0, 'neon', false));
  }
  for (const [x, w] of [[-16, 8], [0, 16], [16, 8]]) boxes.push(B(x, fire + 1.0, w, 1.0, 1.1, '#39404f'));
  boxes.push(...perimeter(W, L, 9, '#a9b2bf', '#3d8bff'));
  for (let i = 0; i < 7; i++) { const z = fire - 6 - i * 20; boxes.push(B(-W + 0.6, z, 1.2, 1.2, 9, '#8c95a3'), B(W - 0.6, z, 1.2, 1.2, 9, '#8c95a3')); }
  // a few blocks behind the line to practise jumps and slides
  boxes.push(B(-17, 72, 3, 3, 1.4, '#9aa5b5'), B(-17, 76, 3, 3, 2.8, '#9aa5b5'), B(17, 72, 4, 1.2, 2.2, '#9aa5b5'), B(12, 77, 1.2, 5, 1.6, '#9aa5b5'));
  return {
    id: 'range', name: 'Shooting Range', size: [W * 2, L * 2], boxes,
    theme: { skyTop: '#4a9cff', skyHorizon: '#d4ebff', ground: '#9aa5b5', fogNear: 130, fogFar: 270 },
    spawn: { x: 0, y: 0, z: 70, yaw: 0 },
    fireZ: fire
  };
}

// ============================================================ ARENAS
/* Every arena is built for two teams: blue spawns at the -z end, red at +z, and each side is the
   other turned half way round (rot180), so neither has the better half. Heights keep to a few
   values: low cover 1.1-1.4, chest walls 2.4, walls 3.2+, platforms 3.2-3.8 (up a ramp).
   One jump clears 2.6. */
const PAL = { floor: '#c4cad2', floor2: '#b4bbc5', wall: '#eef0f3', wall2: '#e0e4e9', ramp: '#d5dae1', trim: '#7b8592', A: '#3d8bff', B: '#ff5a52' };
function T(x, z, sx, sz, h, col, y0) { return B(x, z, sx, sz, h, col || PAL.wall, y0, 'tile'); }
function cap(x, z, sx, sz, y, col) { return B(x, z, sx + 0.06, sz + 0.06, 0.14, col || PAL.trim, y, 'smooth', false); }
/** a panelled block with a thin trim cap */
function W(x, z, sx, sz, h, y0, col) { const b = y0 || 0; return [T(x, z, sx, sz, h, col, b), cap(x, z, sx, sz, b + h)]; }
/** a panelled wall with window / door holes and a trim cap */
function PW(x, z, len, alongZ, h, holes, col, thick) {
  const t = thick || 0.8;
  return [...holed(x, z, len, alongZ, h, t, holes, col || PAL.wall, 'tile'), alongZ ? cap(x, z, t, len, h) : cap(x, z, len, t, h)];
}
/** a team's spawn: a darker band with the team colour along its front (blue at -z) */
function spawnBase(z, w, col) {
  const blue = z < 0;
  return [B(0, z, w, 7, 0.05, col || PAL.floor2, 0, 'tile', false), B(0, z + (blue ? 3.5 : -3.5), w, 0.3, 0.08, blue ? PAL.A : PAL.B, 0, 'neon', false)];
}
/* Spawn cover (their ask, 2026-12-14: at the start nobody should be able to see, or shoot, the
   other side). Every arena has a screen across the front of each team's spawn line: wider than the
   line and too tall to see over, so every line from one side's spawns to the other's passes through
   one. You walk out round either end; bots are sent round it too (the map's exits, bots.js viaFor).
   The FFA spots are places none of the others can see (found by a search over each floor: six on the
   open Courtyard, ten elsewhere), in an order where five in a row (an FFA start) can't see each other
   a step off them either, mostly. Checked with the game's own bullet ray between every pair. */
/** the team's colour in a line along both faces of a screen (`half` each way of x 0 at z, `t` thick) */
function screenLines(z, half, t, y) {
  const c = z < 0 ? PAL.A : PAL.B;
  return [D(0, z - t / 2 - 0.03, half * 2 - 0.6, 0.06, 0.16, c, y, 'neon'), D(0, z + t / 2 + 0.03, half * 2 - 0.6, 0.06, 0.16, c, y, 'neon')];
}
/** a panelled screen wall with a trim cap and the team's lines */
function spawnScreen(z, half, h, col) {
  return [...W(0, z, half * 2, 0.8, h, 0, col || PAL.wall2), ...screenLines(z, half, 0.8, h - 0.55)];
}
/** where a bot walks to get round the two screens at ±z: past each end */
const screenExits = (z, half) => [[-half - 1.8, z], [half + 1.8, z], [-half - 1.8, -z], [half + 1.8, -z]];

/* ---- Arena: light panels, tall walls. A gate in the middle (walk through it, or up the ramps
   onto its roof), a walkway along one wall with a ramp at each end, a small house with doors and
   windows, window walls to shoot through. */
function mapArena() {
  const b = [B(0, 0, 60, 60, 0.03, PAL.floor, 0, 'tile', false)];
  for (const [x, z, sx, sz] of [[0, -31, 64, 2], [0, 31, 64, 2], [-31, 0, 2, 60], [31, 0, 2, 60]]) b.push(...W(x, z, sx, sz, 8));
  b.push(...spawnBase(-26.5, 30), ...spawnBase(26.5, 30));
  // (the screens stand where window walls did: through their windows each side's spawn saw the other's)
  b.push(...spawnScreen(-20.5, 9, 3.6), ...spawnScreen(20.5, 9, 3.6));
  b.push(T(-4, 0, 0.8, 10, 3.2, PAL.wall2), T(4, 0, 0.8, 10, 3.2, PAL.wall2), T(0, 0, 8.8, 10, 0.6, PAL.wall, 3.2));
  b.push(RAMP(-8.2, 0, 7.6, 4, 3.8, '+x', PAL.ramp), RAMP(8.2, 0, 7.6, 4, 3.8, '-x', PAL.ramp));
  b.push(...W(0, -4.3, 3.4, 0.6, 1.1, 3.8), ...W(0, 4.3, 3.4, 0.6, 1.1, 3.8));
  const s = [];
  s.push(...W(-26.5, -7, 7, 18, 3.2, 0, PAL.wall2));
  s.push(RAMP(-28, -19.5, 4, 7, 3.2, '+z', PAL.ramp), RAMP(-28, 5, 4, 6, 3.2, '-z', PAL.ramp));
  s.push(...W(-23.3, -7, 0.6, 9, 1.1, 3.2));
  s.push(...PW(14, -11, 8, true, 3.6, [[0, 2.4, 0, 2.8]]), ...PW(24, -11, 8, true, 3.6, [[0, 2.4, 0, 2.8]]));
  s.push(...PW(19, -7, 10.8, false, 3.6, [[-2.6, 2.2, 1.2, 2.6], [2.6, 2.2, 1.2, 2.6]]), ...PW(19, -15, 10.8, false, 3.6, []));
  s.push(T(19, -11, 10.8, 8.8, 0.5, PAL.wall2, 3.6));
  s.push(...PW(-15, 0, 8, true, 3.2, [[-1.9, 2.2, 1.1, 2.5], [1.9, 2.2, 1.1, 2.5]]));
  s.push(...W(-8, -13, 4.5, 1, 1.4), ...W(6.5, -17, 1, 4, 1.4), ...W(9, -4.6, 1, 5, 2.4));
  s.push(T(-13, -18, 2, 2, 4.4, PAL.wall2), cap(-13, -18, 2, 2, 4.4));
  b.push(...s, ...rot180(s));
  return {
    id: 'arena', name: 'Arena', size: [60, 60], boxes: b,
    theme: { skyTop: '#3f8ff0', skyHorizon: '#d3e8ff', ground: '#cfd6df' },
    spawns: { a: teamSpawns(-26.5, Math.PI, 5, 3.6), b: teamSpawns(26.5, 0, 5, 3.6),
      ffa: spots([[18, -16.5, 0, 1.571], [0, -3, 0, 2.88], [18, 16.5, 0, 1.047], [25.5, -9, 0, 0], [-21, -3, 0, 4.974], [1.5, -24, 0, 1.833], [-22.5, 28.5, 0, 5.498], [-9, -4.5, 0, 4.974], [19.5, -9, 0, 1.309], [-16.5, 13.5, 0, 0]]) },
    exits: screenExits(-20.5, 9),
    waypoints: [[0, -12], [0, 12], [0, 0], [-13, -3], [13, 3], [19, -11], [-19, 11], [-24, -24], [24, 24], [-12, -4], [12, 4],
      [-20, -20], [20, 20], [-6, -23], [6, 23], [-21, 0], [21, 0], [26, -12], [-26, 12]]
  };
}

/* ---- Docks: a container yard. A warehouse in the middle (doors east and west, open toward
   both spawns), container rows for cover, one container to climb up a ramp, a crane overhead. */
function container(x, z, alongZ, col, y0) {
  const y = y0 || 0, L = 6, Wd = 2.4, Hc = 2.6, sx = alongZ ? Wd : L, sz = alongZ ? L : Wd, dk = shade(col, 0.72);
  const out = [B(x, z, sx, sz, Hc, col, y, 'smooth')];
  for (let i = -2; i <= 2; i++) {
    const o = i * 1.2;
    if (alongZ) out.push(D(x - Wd / 2 - 0.03, z + o, 0.08, 0.2, Hc - 0.3, dk, y + 0.15), D(x + Wd / 2 + 0.03, z + o, 0.08, 0.2, Hc - 0.3, dk, y + 0.15));
    else out.push(D(x + o, z - Wd / 2 - 0.03, 0.2, 0.08, Hc - 0.3, dk, y + 0.15), D(x + o, z + Wd / 2 + 0.03, 0.2, 0.08, Hc - 0.3, dk, y + 0.15));
  }
  out.push(D(x, z, sx + 0.1, sz + 0.1, 0.18, dk, y + Hc - 0.16), D(x, z, sx + 0.1, sz + 0.1, 0.16, dk, y));
  return out;
}
function crates(x, z, n, y0) {
  const c = '#a8743f', e = '#7b5129', y = y0 || 0, one = (cx, cz, y) => [B(cx, cz, 1.6, 1.6, 1.6, c, y, 'smooth'),
    D(cx, cz, 1.66, 0.18, 1.64, e, y), D(cx, cz, 0.18, 1.66, 1.64, e, y)];
  if (n === 1) return one(x, z, y);
  return [...one(x - 0.85, z, y), ...one(x + 0.85, z, y), ...one(x, z, y + 1.6)];
}
function barrels(x, z) {
  return [[0, 0, '#3f6fb5'], [1.1, 0.2, '#c0392b'], [0.5, 1.0, '#3f6fb5']].flatMap(([dx, dz, c]) =>
    [B(x + dx, z + dz, 0.95, 0.95, 1.3, c, 0, 'smooth'), D(x + dx, z + dz, 1.0, 1.0, 0.08, shade(c, 0.7), 0.4), D(x + dx, z + dz, 1.0, 1.0, 0.08, shade(c, 0.7), 0.9)]);
}
function mapDocks() {
  const C = { floor: '#a3a9b0', wall: '#bfc4cb', line: '#f2c94c', roof: '#7e8792' };
  const b = [B(0, 0, 64, 64, 0.03, C.floor, 0, 'tile', false)];
  for (const [x, z, sx, sz] of [[0, -33, 68, 2], [0, 33, 68, 2], [-33, 0, 2, 64], [33, 0, 2, 64]]) {
    b.push(B(x, z, sx, sz, 8, C.wall, 0, 'tile'), D(x, z, sx + 0.12, sz + 0.12, 1.0, '#5d646e', 0), D(x, z, sx + 0.1, sz + 0.1, 0.3, C.line, 8));
  }
  b.push(...spawnBase(-28.5, 34, '#959ca5'), ...spawnBase(28.5, 34, '#959ca5'));
  // the spawn screens: a row of containers, the middle one two high, with the team's lines along the top
  for (const z of [-24, 24]) {
    const k = z < 0 ? 1 : -1;
    b.push(...container(-6 * k, z, false, '#5d6d7e'), ...container(0, z, false, '#d35400'), ...container(0, z, false, '#2c3e50', 2.6), ...container(6 * k, z, false, '#16a085'));
    b.push(...screenLines(z, 9, 2.6, 2.0));
  }
  for (const x of [-12.5, 12.5]) b.push(D(x, 0, 0.3, 44, 0.04, C.line, 0));
  for (const z of [-12, 12]) b.push(D(0, z, 18, 0.3, 0.04, C.line, 0));
  // the warehouse
  for (const x of [-9.6, 9.6]) b.push(...holed(x, 0, 15, true, 5.6, 0.8, [[0, 4.4, 0, 3.8]], C.wall, 'tile'));
  for (const z of [-7.2, 7.2]) b.push(...holed(0, z, 20, false, 5.6, 0.6, [[0, 16.4, 0, 4.2]], C.wall, 'tile'));
  b.push(B(0, 0, 20.6, 15.4, 0.5, C.roof, 5.6, 'tile'), D(0, 0, 21, 15.8, 0.2, C.line, 6.1));
  b.push(...crates(-4.5, -2.5, 2), ...crates(4.5, 2.5, 2), ...crates(0, 0, 1));
  const s = [];
  s.push(...container(-14, -20, false, '#c0392b'), ...container(14, -21.5, false, '#2e86de'));
  s.push(...container(-24, -10, true, '#27ae60'), RAMP(-24, -16.5, 2.4, 7, 2.6, '+z', '#7b848e'));
  s.push(D(-25.25, -16.5, 0.1, 7, 0.08, C.line, 0), D(-22.75, -16.5, 0.1, 7, 0.08, C.line, 0));
  s.push(...container(20, -8, true, '#e67e22'), ...container(20, -8, true, '#b9561d', 2.6));
  s.push(...container(-16.5, -4.6, false, '#8e44ad'));
  s.push(...crates(-4, -16, 2), ...crates(6.5, -13, 1), ...crates(27, -22.5, 2), ...barrels(-28, -24), ...barrels(13, -30.6));
  b.push(...s, ...rot180(s));
  // a gantry crane across the yard (its legs are posts in the way)
  for (const x of [-30.5, 30.5]) for (const z of [-3, 3]) b.push(B(x, z, 0.8, 0.8, 15, '#f2b134', 0, 'smooth'));
  b.push(D(0, -3, 62, 0.9, 1.1, '#f2b134', 15), D(0, 3, 62, 0.9, 1.1, '#f2b134', 15), D(6, 0, 3, 7, 1.4, '#d99a1e', 14.6), D(6, 0, 0.12, 0.12, 6, '#2b2f36', 8.6));
  return {
    id: 'docks', name: 'Docks', size: [64, 64], boxes: b,
    theme: { skyTop: '#3d86e0', skyHorizon: '#d6e7f7', ground: '#8f969e' },
    spawns: { a: teamSpawns(-28.5, Math.PI, 5, 3.6), b: teamSpawns(28.5, 0, 5, 3.6),
      ffa: spots([[5.5, -15.5, 0, 2.88], [16, 8.5, 0, 1.571], [25, -30.5, 0, 2.618], [-11, 29.5, 0, 6.021], [4, 5.5, 0, 0.524], [-12.5, 5.5, 0, 5.76], [-21.5, -20, 0, 4.189], [29.5, -8, 0, 2.618], [-27.5, 7, 0, 5.76], [13, 23.5, 0, 1.047]]) },
    exits: screenExits(-24, 9),
    waypoints: [[2, -3], [-2, 3], [-6, -4], [6, 4], [0, -10], [0, 10], [-14, 0], [14, 0], [-20.5, -16], [20.5, 16], [-21, -9], [21, 9],
      [-12, -14], [12, 14], [26, -14], [-26, 14], [-8, -22], [8, 22], [-28, 0], [28, 0]]
  };
}

/* ---- Plaza: a small town square. Four houses around a cross of streets, a fountain in the
   middle, market stalls, trees and lamps; a raised terrace on two of the houses. */
function house(x, z, w, d, h, col, door) {
  const out = [B(x, z, w, d, h, col, 0, 'tile'), B(x, z, w + 0.4, d + 0.4, 0.45, shade(col, 0.8), h, 'smooth')];
  const glass = '#3b4a5c', sill = '#f4efe6';
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const len = nx ? d : w, n = Math.max(1, Math.floor((len - 1) / 3.2));
    const isDoor = door && door[0] === nx && door[1] === nz;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 3.2;
      for (let y = 1.3; y + 1.6 < h - 0.3; y += 3) {
        if (isDoor && y < 2 && Math.abs(off) < 1.7) continue;
        const fx = nx ? x + nx * (w / 2 + 0.05) : x + off, fz = nz ? z + nz * (d / 2 + 0.05) : z + off;
        out.push(D(fx, fz, nx ? 0.1 : 1.3, nz ? 0.1 : 1.3, 1.6, glass, y));
        out.push(D(nx ? fx + nx * 0.06 : fx, nz ? fz + nz * 0.06 : fz, nx ? 0.14 : 1.7, nz ? 0.14 : 1.7, 0.16, sill, y - 0.16));
      }
    }
    if (isDoor) {
      const fx = nx ? x + nx * (w / 2 + 0.05) : x, fz = nz ? z + nz * (d / 2 + 0.05) : z;
      out.push(D(fx, fz, nx ? 0.1 : 1.6, nz ? 0.1 : 1.6, 2.6, '#6b4a2f', 0));
      out.push(D(nx ? fx + nx * 0.6 : fx, nz ? fz + nz * 0.6 : fz, nx ? 1.2 : 3.4, nz ? 1.2 : 3.4, 0.14, door[2] || '#c0392b', 3.0));
    }
  }
  return out;
}
function stall(x, z, col) {
  const out = [];
  for (const dx of [-1.5, 1.5]) for (const dz of [-1, 1]) out.push(B(x + dx, z + dz, 0.2, 0.2, 2.7, '#6b4a2f', 0, 'smooth'));
  for (let i = 0; i < 4; i++) out.push(D(x - 1.35 + i * 0.9, z, 0.9, 2.6, 0.14, i % 2 ? '#f4efe6' : col, 2.7));
  out.push(B(x, z + 0.6, 3.2, 0.9, 1.05, '#8b5a33', 0, 'smooth'), D(x - 0.7, z + 0.6, 0.8, 0.6, 0.3, '#e74c3c', 1.05), D(x + 0.6, z + 0.6, 0.9, 0.6, 0.3, '#f1c40f', 1.05));
  return out;
}
function lamp(x, z) { return [B(x, z, 0.25, 0.25, 4, '#2f3540', 0, 'smooth'), D(x, z, 0.6, 0.6, 0.5, '#fff4c2', 4, 'neon'), D(x, z, 0.8, 0.8, 0.12, '#2f3540', 4.5)]; }
function mapPlaza() {
  const C = { floor: '#cfc3b1', street: '#b9ad9c', wall: '#d9c6a8' };
  const b = [B(0, 0, 64, 64, 0.03, C.floor, 0, 'tile', false)];
  // the town wall round it: house fronts of different colours and heights
  const fronts = [['#e3b98f', 9], ['#d98b6c', 7.5], ['#a8c5a0', 8.5], ['#efe0c2', 7], ['#c9a2c8', 9.5], ['#8fb9c9', 8]];
  let i = 0;
  for (const [x, z, sx, sz] of [[-21.5, -33, 23, 2], [0, -33, 20, 2], [21.5, -33, 23, 2], [-21.5, 33, 23, 2], [0, 33, 20, 2], [21.5, 33, 23, 2],
    [-33, -20, 2, 24], [-33, 0, 2, 16], [-33, 20, 2, 24], [33, -20, 2, 24], [33, 0, 2, 16], [33, 20, 2, 24]]) {
    const [col, h] = fronts[i++ % fronts.length];
    b.push(...house(x, z, sx, sz, h, col));
  }
  b.push(...spawnBase(-28, 30, C.street), ...spawnBase(28, 30, C.street));
  b.push(...spawnScreen(-23.5, 8.5, 3.4, '#e3d3b8'), ...spawnScreen(23.5, 8.5, 3.4, '#e3d3b8'));
  b.push(B(0, 0, 64, 9, 0.04, C.street, 0, 'tile', false), B(0, 0, 9, 64, 0.04, C.street, 0, 'tile', false));
  // fountain
  b.push(B(0, 0, 7, 7, 0.8, '#d8d0c2', 0, 'tile'), B(0, 0, 6, 6, 0.06, '#5bb8f0', 0.8, 'glass', false), T(0, 0, 1.2, 1.2, 2.4, '#e8e1d4'),
    B(0, 0, 2.8, 2.8, 0.35, '#d8d0c2', 2.4, 'tile'), D(0, 0, 0.5, 0.5, 1.0, '#9fd8ff', 2.75, 'glass'));
  const s = [];
  s.push(...house(-18, -14, 12, 16, 6.5, '#e8c39e', [0, 1, '#2e86de']), ...house(18, -14, 12, 16, 7.5, '#d98b6c', [-1, 0, '#27ae60']));
  // a terrace on the west house, up a ramp from the cross street, with a rail to hide behind
  s.push(T(-10.8, -14, 2.4, 12, 3.2, '#d8c9b2'), RAMP(-10.8, -5, 2.4, 6, 3.2, '-z', '#cdbea7'), ...W(-9.75, -15, 0.3, 7, 1.0, 3.2, '#f4efe6'));
  s.push(...stall(-6.5, -16, '#e74c3c'), ...stall(7, -19, '#2e86de'));
  s.push(...crates(5, -9, 1), ...crates(-27, -9, 2), ...barrels(26, -24));
  s.push(B(-12.5, -28.5, 2, 2, 0.7, '#b8a58a', 0, 'tile'), ...tree(-12.5, -28.5, 1, 0.7), B(10.5, -9, 2, 2, 0.7, '#b8a58a', 0, 'tile'), ...tree(10.5, -9, 1, 0.7));
  s.push(...lamp(-5.5, -6), ...lamp(25, -5.5), ...lamp(-25, -26));
  s.push(...W(-28, -4, 1, 5, 1.4, 0, '#d8c9b2'));
  b.push(...s, ...rot180(s));
  return {
    id: 'plaza', name: 'Plaza', size: [64, 64], boxes: b,
    theme: { skyTop: '#4a92ee', skyHorizon: '#e3eefb', ground: '#b9ad9c' },
    spawns: { a: teamSpawns(-28, Math.PI, 5, 3.4), b: teamSpawns(28, 0, 5, 3.4),
      ffa: spots([[-21.5, 4, 0, 4.974], [2.5, 16, 0, 0.262], [-8, 29.5, 0, 4.974], [-29, -30.5, 0, 4.451], [28, -18.5, 0, 2.88], [19, -3.5, 0, 1.833], [-2, -14, 0, 3.403], [-26, 10, 0, 0], [8.5, -26, 0, 1.571], [26.5, 13, 0, 0.262]]) },
    exits: screenExits(-23.5, 8.5),
    waypoints: [[0, -6], [0, 6], [-6, 0], [6, 0], [-16, 0], [16, 0], [-27, 0], [27, 0], [-8, -12], [8, 12], [-27, -14], [27, 14],
      [0, -20], [0, 20], [-9, -22], [9, 22], [8, -14], [-8, 14], [27, -16], [-27, 16]]
  };
}

/* ---- Courtyard: a temple garden. Covered walkways along the east and west walls, a raised
   pavilion in the middle (steps up, a roof on four pillars), hedges for cover, two ponds. */
function mapCourtyard() {
  const C = { floor: '#d6cdbb', path: '#c8bea9', stone: '#e9e2d3', roof: '#a65a42', hedge: '#4f8f4a', hedge2: '#5ea457', wall: '#d9cfbb' };
  const b = [B(0, 0, 60, 60, 0.03, C.floor, 0, 'tile', false)];
  for (const [x, z, sx, sz] of [[0, -31, 64, 2], [0, 31, 64, 2], [-31, 0, 2, 60], [31, 0, 2, 60]]) b.push(B(x, z, sx, sz, 7, C.wall, 0, 'tile'), B(x, z, sx + 0.4, sz + 0.4, 0.5, C.roof, 7, 'smooth'));
  b.push(...spawnBase(-26.5, 26, C.path), ...spawnBase(26.5, 26, C.path));
  // the spawn screens: a tall hedge (in place of two low ones)
  for (const z of [-21.8, 21.8]) b.push(B(0, z, 18, 1.6, 3.6, C.hedge2, 0, 'smooth'), ...screenLines(z, 9, 1.6, 3.05));
  b.push(B(0, 0, 4, 46, 0.04, C.path, 0, 'tile', false), B(0, 0, 40, 4, 0.04, C.path, 0, 'tile', false));
  // pavilion: a step, a platform, four pillars and a tiled roof
  b.push(T(0, 0, 13, 13, 0.5, C.stone), T(0, 0, 11, 11, 1.0, C.stone));
  for (const x of [-4.6, 4.6]) for (const z of [-4.6, 4.6]) b.push(T(x, z, 1, 1, 4.2, '#f4efe6', 1.0));
  b.push(B(0, 0, 12.4, 12.4, 0.5, C.roof, 5.2, 'tile'), B(0, 0, 9, 9, 0.6, shade(C.roof, 0.85), 5.7, 'tile'), B(0, 0, 4, 4, 0.5, C.roof, 6.3, 'tile'));
  b.push(...W(0, -2.2, 3.2, 0.8, 1.0, 1.0, '#f4efe6'), ...W(0, 2.2, 3.2, 0.8, 1.0, 1.0, '#f4efe6'));
  const s = [];
  // covered walkway along the west wall (pillars, a roof you can't stand on), a low wall between pillars
  for (let z = -21; z <= -3; z += 6) s.push(T(-25, z, 0.9, 0.9, 4, '#f4efe6'));
  s.push(B(-27.5, -12, 6, 20, 0.4, C.roof, 4, 'tile'), ...W(-25, -15, 0.6, 4.6, 1.1, 0, C.stone));
  // hedges
  s.push(B(-14, -13, 8, 1.4, 1.6, C.hedge, 0, 'smooth'), B(-17.3, -16.3, 1.4, 5.2, 1.6, C.hedge, 0, 'smooth'));
  s.push(B(11, -15, 1.4, 7, 2.6, C.hedge2, 0, 'smooth'), B(14, -9, 7, 1.4, 1.6, C.hedge, 0, 'smooth'));
  // pond with a stone rim (step over it), a lantern, trees
  s.push(B(17.5, -21, 8, 6, 0.35, C.stone, 0, 'tile'), B(17.5, -21, 7, 5, 0.06, '#5bb8f0', 0.35, 'glass', false));
  s.push(...lamp(-9, -7), ...tree(-25.5, -27, 1.1), ...tree(24, -14, 0.9), ...crates(-20, -6, 1));
  b.push(...s, ...rot180(s));
  return {
    id: 'courtyard', name: 'Courtyard', size: [60, 60], boxes: b,
    theme: { skyTop: '#3d8de8', skyHorizon: '#e4eefb', ground: '#c8bea9' },
    spawns: { a: teamSpawns(-26.5, Math.PI, 5, 3.4), b: teamSpawns(26.5, 0, 5, 3.4),
      ffa: spots([[3, 28.5, 0, 5.236], [-22.5, -28.5, 0, 3.927], [28.5, -16.5, 0, 2.618], [-28.5, 10.5, 0, 5.236], [9, -13.5, 0, 2.356], [21, -12, 0, 2.094]]) },
    exits: screenExits(-21.8, 9),
    waypoints: [[0, -9], [0, 9], [-9, 0], [9, 0], [0, 0, 1.0], [-20, -12], [20, 12], [-14, -18], [14, 18], [17, -12], [-17, 12],
      [-27, -12], [27, 12], [6, -18], [-6, 18], [-10, -24], [10, 24], [22, -6], [-22, 6]]
  };
}

/* ---- Foundry: the big one, for the modes with more players (their ask, 2026-12-16: "bigger map for more players").
   Half as wide again as the others (92 a side). A foundry hall in the middle (doors north and south, a side door
   east and west, a flat roof you walk up onto from either side), container yards and low walls between it and the
   spawns, a silo and a raised walkway in two corners, a loading dock on the east. A third side's start (green,
   1v1v1 and 2v2v2) along the west wall, behind a screen of its own. */
function mapFoundry() {
  const F = { floor: '#c3c6c4', floor2: '#b2b7b8', wall: '#e3ddd2', wall2: '#d3ccbf', steel: '#7f8a96', dark: '#5d6670', roof: '#8d969f', hazard: '#f2b134', glow: '#ff8a3a' };
  const b = [B(0, 0, 92, 92, 0.03, F.floor, 0, 'tile', false)];
  for (const [x, z, sx, sz] of [[0, -47, 96, 2], [0, 47, 96, 2], [-47, 0, 2, 92], [47, 0, 2, 92]]) b.push(...W(x, z, sx, sz, 9, 0, F.wall));
  b.push(...spawnBase(-40.5, 40, F.floor2), ...spawnBase(40.5, 40, F.floor2));
  b.push(...spawnScreen(-33.5, 12, 3.8, F.wall2), ...spawnScreen(33.5, 12, 3.8, F.wall2));
  // the third side's start: its band, and a screen across it as long as the others' (its lines green)
  const g3 = PAD_COLORS[2];
  b.push(B(-40.5, 0, 7, 40, 0.05, F.floor2, 0, 'tile', false), B(-37, 0, 0.3, 40, 0.08, g3, 0, 'neon', false));
  b.push(...W(-33.5, 0, 0.8, 28, 3.8, 0, F.wall2), D(-33.93, 0, 0.06, 27.4, 0.16, g3, 3.25, 'neon'), D(-33.07, 0, 0.06, 27.4, 0.16, g3, 3.25, 'neon'));
  // the loading dock across from it (east): a low deck, a ramp at each end, crates on it
  b.push(T(40, 0, 8, 16, 1.4, F.wall2), cap(40, 0, 8, 16, 1.4), RAMP(40, -10.5, 8, 5, 1.4, '+z', F.roof), RAMP(40, 10.5, 8, 5, 1.4, '-z', F.roof));
  b.push(...crates(41, -3, 2, 1.4), ...crates(39, 4, 1, 1.4));
  // the hall: 24 by 16, walls 5.5 high, its roof's top at 6
  const hw = 12, hd = 8, hh = 5.5, holesNS = [[0, 4.4, 0, 3.4], [-7.5, 2.6, 1.6, 3.2], [7.5, 2.6, 1.6, 3.2]];
  b.push(...PW(0, -hd, hw * 2, false, hh, holesNS, F.wall2), ...PW(0, hd, hw * 2, false, hh, holesNS, F.wall2));
  b.push(...PW(-hw, 0, hd * 2, true, hh, [[-6, 2.4, 0, 2.9]], F.wall2), ...PW(hw, 0, hd * 2, true, hh, [[6, 2.4, 0, 2.9]], F.wall2));
  b.push(T(0, 0, hw * 2 + 0.8, hd * 2 + 0.8, 0.5, F.roof, hh), cap(0, 0, hw * 2 + 0.8, hd * 2 + 0.8, hh + 0.5, F.dark));
  // up onto the roof: a ramp along the west wall's outside (up to the north), and the east one (up to the south)
  b.push(RAMP(-hw - 2.4, 2.4, 4, 12, hh + 0.5, '+z', F.roof), RAMP(hw + 2.4, -2.4, 4, 12, hh + 0.5, '-z', F.roof));
  // the furnace in the middle, glowing on top
  b.push(T(0, 0, 4, 4, 3, F.steel), B(0, 0, 3.4, 3.4, 0.12, F.glow, 3, 'neon', false));
  const s = [];
  // inside the hall: a low wall each side of the furnace
  s.push(...W(-6.5, -3.2, 0.8, 3.6, 1.3), ...W(5, -4.6, 3.2, 0.8, 1.3));
  // the container yards
  s.push(...container(-26, -14, true, '#c0563f'), ...container(-23.2, -14, true, '#3f7fc0'), ...container(-26, -14, true, '#d9a23a', 2.6));
  s.push(...container(24, -24, false, '#4a9a6a'), ...container(24, -21.2, false, '#c0563f'), ...container(29.5, -10, true, '#3f7fc0'));
  // low walls half way out, crates
  s.push(...W(-12, -24, 7, 0.8, 1.3), ...W(12, -28.5, 0.8, 6, 1.3), ...W(0, -20.5, 6, 0.8, 1.3), ...W(-30, -26, 0.8, 5, 1.3));
  s.push(...crates(-17, -7, 2), ...crates(17.5, -36, 1), ...crates(-8, -31, 1));
  s.push(...container(8, -14, false, '#d9a23a'), ...container(-12, -15.5, false, '#4a9a6a'), ...container(18, -13, true, '#c0563f'));
  // a shed: a window north, a door south and east, a roof
  s.push(...PW(-22, -35, 8, false, 3.2, [[0, 2.2, 1.2, 2.4]], F.wall2), ...PW(-22, -29, 8, false, 3.2, [[1.8, 2.4, 0, 2.6]], F.wall2));
  s.push(...PW(-26, -32, 6, true, 3.2, [], F.wall2), ...PW(-18, -32, 6, true, 3.2, [[0, 2.4, 0, 2.6]], F.wall2), T(-22, -32, 8.8, 6.8, 0.4, F.roof, 3.2));
  // a silo in the corner, with a hazard band
  s.push(T(-38, -30, 5, 5, 9, F.steel), cap(-38, -30, 5, 5, 9, F.dark), D(-38, -30, 5.12, 5.12, 0.5, F.hazard, 2.6, 'smooth'));
  // a raised walkway in the other corner, a ramp up to it
  s.push(T(37, -38.5, 10, 5, 2.6, F.wall2), cap(37, -38.5, 10, 5, 2.6), RAMP(29, -38.5, 6, 5, 2.6, '+x', F.roof));
  s.push(...W(37, -36.3, 10, 0.5, 1.0, 2.6));
  // pipes overhead (nothing to bump into)
  s.push(D(-20, -18, 0.6, 30, 0.6, F.dark, 7.2), D(20, -30, 26, 0.6, 0.6, F.dark, 6.6));
  b.push(...s, ...rot180(s));
  return {
    id: 'foundry', name: 'Foundry', size: [92, 92], boxes: b,
    theme: { skyTop: '#4a86d8', skyHorizon: '#e8e0d2', ground: '#bfc2c0' },
    spawns: { a: teamSpawns(-40.5, Math.PI, 5, 3.4), b: teamSpawns(40.5, 0, 5, 3.4),
      c: [-6.8, -3.4, 0, 3.4, 6.8].map(z => ({ x: -40.5, y: 0, z, yaw: -Math.PI / 2 })),
      // (ten spots none of the others sees: a search over its floor with the bullet ray, as the other maps' FFA spots)
      ffa: spots([[-43.5, -24], [43.5, 43.5], [40.5, -43.5], [-16.5, 31.5], [4.5, -12], [34.5, 7.5], [-31.5, 4.5], [15, -36], [-19.5, -31.5], [27, -13.5]]) },
    // (the third side's screen stands across x: bots.js viaFor)
    exits: screenExits(-33.5, 12).concat([[-33.5, -15.8, 'x'], [-33.5, 15.8, 'x']]),
    waypoints: [[0, -12], [0, 12], [-6, 0], [6, 0], [-20, -20], [20, 20], [-20, 0], [20, 0], [-30, -22], [30, 22], [-8, -27], [8, 27],
      [30, -31], [-30, 31], [-14, 5], [14, -5], [-6, -36], [6, 36], [-28, -4], [28, 4], [36, -14], [-36, 14]]
  };
}

/** a three-sided match's third side (green, 1v1v1 / 2v2v2: their ask, 2026-12-16): where it starts. A map made for it can
    say (spawns.c); else it's worked out once, on the map while it's loaded: the floor spot as far from both other sides'
    starts as they are from each other (the line between them, out at the edge), where nobody at either start can see
    it, and the spots nearest it for the rest of the side. The same on every game (its own colliders, in a fixed order) */
function thirdSpawns(map) {
  const sp = map.spawns;
  if (sp.c && sp.c.length) return sp.c;
  if (World.def !== map) return sp.ffa;
  const mid = l => ({ x: l.reduce((t, p) => t + p.x, 0) / l.length, z: l.reduce((t, p) => t + p.z, 0) / l.length });
  const ca = mid(sp.a), cb = mid(sp.b), hx = map.size[0] / 2 - 2, hz = map.size[1] / 2 - 2;
  const eye = new THREE.Vector3(), dir = new THREE.Vector3();
  const seen = (x, z) => sp.a.concat(sp.b).some(s => {
    eye.set(s.x, 2.2, s.z); dir.set(x - s.x, 0, z - s.z);
    const d = dir.length(); dir.divideScalar(d || 1);
    return World.raycast(eye, dir, d) >= d - 0.3;
  });
  const free = [];
  for (let x = -Math.floor(hx); x <= hx; x++) for (let z = -Math.floor(hz); z <= hz; z++) {
    if (!World.boxFree(x, 0.05, z, 0.75, 2.6)) continue;
    const da = Math.hypot(x - ca.x, z - ca.z), db = Math.hypot(x - cb.x, z - cb.z);
    free.push({ x, z, s: Math.min(da, db) - 1.5 * Math.abs(da - db) });
  }
  free.sort((p, q) => q.s - p.s || p.x - q.x || p.z - q.z);
  const first = free.find(p => !seen(p.x, p.z)) || free[0];
  if (!first) return sp.ffa;
  const out = [first];
  const dist = p => Math.hypot(p.x - first.x, p.z - first.z);
  const near = free.filter(p => p !== first && dist(p) < 9).sort((p, q) => dist(p) - dist(q) || p.x - q.x || p.z - q.z);
  for (const p of near) { if (out.length >= 5) break; if (out.every(o => Math.hypot(o.x - p.x, o.z - p.z) >= 1.9) && !seen(p.x, p.z)) out.push(p); }
  return (sp.c = out.map(p => ({ x: p.x, y: 0, z: p.z, yaw: faceCentre(p.x, p.z) })));
}

const MAPS = {
  lobby: buildLobby(),
  range: buildRange(),
  arenas: [mapArena(), mapDocks(), mapPlaza(), mapCourtyard(), mapFoundry()]
};
MAPS.byId = {};
for (const m of MAPS.arenas) MAPS.byId[m.id] = m;
