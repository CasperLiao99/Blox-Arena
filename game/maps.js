/* =====================================================================
   maps.js — the lobby and the arenas. Every solid is an axis-aligned
   box: [x, yCenter, z, sizeX, sizeY, sizeZ, color, kind, collide]
   kind: 'stud' (studded top) | 'smooth' | 'neon' | 'glass'
   ===================================================================== */
'use strict';

/** box from the ground (or y0) up */
function B(x, z, sx, sz, h, color, y0, kind, collide) {
  const b = y0 || 0;
  return [x, b + h / 2, z, sx, h, sz, color, kind || 'stud', collide !== false];
}
/** mirror a list of boxes across Z (team symmetry) */
function mirrorZ(list) { return list.map(b => [b[0], b[1], -b[2], b[3], b[4], b[5], b[6], b[7], b[8]]); }
function mirrorX(list) { return list.map(b => [-b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8]]); }
function stairs(x0, dirX, z, width, steps, totalH, totalLen, color, alongZ) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const h = (totalH / steps) * (i + 1), len = totalLen / steps;
    const c = x0 + dirX * (len * i + len / 2);
    out.push(alongZ ? B(z, c, width, len + 0.03, h, color) : B(c, z, len + 0.03, width, h, color));
  }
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
function tree(x, z, s) {
  s = s || 1;
  return [B(x, z, 0.7 * s, 0.7 * s, 2.6 * s, '#7a5230', 0, 'smooth'),
    B(x, z, 3.2 * s, 3.2 * s, 2.4 * s, '#3f9b4b', 2.2 * s, 'smooth'),
    B(x, z, 2.2 * s, 2.2 * s, 1.4 * s, '#4fb35b', 4.5 * s, 'smooth')];
}
function teamSpawns(z, yaw, count, spread) {
  const out = [];
  for (let i = 0; i < count; i++) out.push({ x: (i - (count - 1) / 2) * (spread || 3.4), y: 0, z, yaw });
  return out;
}
function ringSpawns(r, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: Math.sin(a) * r, y: 0, z: Math.cos(a) * r, yaw: Math.atan2(Math.sin(a), Math.cos(a)) });
  }
  return out;
}

// ============================================================ LOBBY
/* Queue stations: one pad per team (FFA: one shared pad). Players standing on a
   pad fill that team; when every pad of a station is full the match starts. */
const QUEUE_Z = -24;
const PAD_COLORS = ['#3d8bff', '#ff5a52'];
const FFA_COLOR = '#c084fc';
const QUEUE_STATIONS = [
  { id: '1v1', label: '1v1', x: -27, teams: [1, 1] },
  { id: '2v2', label: '2v2', x: -9, teams: [2, 2] },
  { id: '3v3', label: '3v3', x: 9, teams: [3, 3] },
  { id: 'ffa', label: 'FFA', x: 27, teams: [5], ffa: true }
];
for (const st of QUEUE_STATIONS) {
  st.pads = st.ffa
    ? [{ x: st.x, z: QUEUE_Z, half: 3.0, size: 5, color: FFA_COLOR, team: 0 }]
    : [{ x: st.x - 3.0, z: QUEUE_Z, half: 2.3, size: 1, color: PAD_COLORS[0], team: 0 },
       { x: st.x + 3.0, z: QUEUE_Z, half: 2.3, size: 1, color: PAD_COLORS[1], team: 1 }];
  st.pads.forEach((p, i) => { p.size = st.teams[i]; });
}
const LOBBY_KIOSK = { x: -40, z: 6 };       // avatar booth
const RANGE_PORTAL = { x: 44, z: 8 };       // walk through it to teleport to the shooting range

function buildLobby() {
  const boxes = [];
  const floor = '#d9dee6', path = '#c2c9d4', dark = '#2b3140', frame = '#39404f';
  boxes.push(B(0, 0, 96, 96, 0.04, floor, 0, 'stud', false));
  boxes.push(B(0, -6, 8, 30, 0.05, path, 0, 'stud', false));
  boxes.push(B(0, QUEUE_Z, 76, 10, 0.05, path, 0, 'stud', false));
  boxes.push(B(23, 8, 42, 6, 0.05, path, 0, 'stud', false));
  // queue stations: back wall, roof beam, pads with neon edges
  for (const st of QUEUE_STATIONS) {
    const wz = QUEUE_Z - 5;
    boxes.push(B(st.x, wz, 15, 1, 9.5, frame), B(st.x, wz + 0.9, 15.6, 2.6, 0.6, dark, 9.5));
    boxes.push(B(st.x - 7.6, wz + 2.2, 0.8, 5, 9.5, frame), B(st.x + 7.6, wz + 2.2, 0.8, 5, 9.5, frame));
    for (const p of st.pads) {
      const s = p.half * 2;
      boxes.push(B(p.x, p.z, s + 0.8, s + 0.8, 0.26, dark, 0, 'smooth'));
      boxes.push(B(p.x, p.z, s, s, 0.3, p.color, 0, 'stud'));
      const e = s / 2 + 0.25;
      boxes.push(B(p.x, p.z - e, s + 0.7, 0.18, 0.34, p.color, 0, 'neon', false), B(p.x, p.z + e, s + 0.7, 0.18, 0.34, p.color, 0, 'neon', false),
        B(p.x - e, p.z, 0.18, s + 0.7, 0.34, p.color, 0, 'neon', false), B(p.x + e, p.z, 0.18, s + 0.7, 0.34, p.color, 0, 'neon', false));
    }
  }
  // fountain
  boxes.push(B(0, 0, 9, 9, 0.8, '#aab3c2'), B(0, 0, 7.6, 7.6, 0.7, '#55b6ff', 0.15, 'glass', false), B(0, 0, 1.6, 1.6, 2.2, '#aab3c2'), B(0, 0, 3.2, 3.2, 0.4, '#aab3c2', 2.2));
  // avatar booth (west)
  const k = LOBBY_KIOSK;
  boxes.push(B(k.x - 3, k.z, 1, 8, 5, dark), B(k.x + 0.5, k.z - 3.6, 6, 0.8, 5, dark), B(k.x + 0.5, k.z + 3.6, 6, 0.8, 5, dark),
    B(k.x + 0.5, k.z, 7, 8.6, 0.6, '#ffb02e', 5), B(k.x + 1.5, k.z, 1.6, 5, 1.6, frame), B(k.x + 2.35, k.z, 0.1, 4.6, 0.2, '#3d8bff', 1.6, 'neon', false));
  // stats board + credits (west wall)
  boxes.push(B(-46.6, -8, 1, 9, 6.5, dark), B(-46.6, 16, 1, 6, 3, dark));
  // shooting range portal (east): frame + glowing doorway
  const rp = RANGE_PORTAL;
  boxes.push(B(rp.x + 0.6, rp.z - 3.6, 1.4, 1.2, 7.5, frame), B(rp.x + 0.6, rp.z + 3.6, 1.4, 1.2, 7.5, frame), B(rp.x + 0.6, rp.z, 1.6, 8.4, 1.2, frame, 7.5));
  boxes.push(B(rp.x + 0.9, rp.z, 0.3, 6, 7.5, '#47c6ff', 0, 'glass', false), B(rp.x + 1.6, rp.z, 1, 9, 9, dark));
  boxes.push(B(rp.x - 0.2, rp.z, 0.2, 6.6, 0.25, '#47c6ff', 0, 'neon', false));
  // benches, lamps, trees
  for (const [x, z] of [[-12, 10], [12, 16], [-12, 20], [12, 26]]) boxes.push(B(x, z, 4, 1.2, 0.9, '#8b5a33'), B(x, z + 0.5, 4, 0.3, 1.8, '#8b5a33'));
  for (const [x, z] of [[-38, -34], [38, -34], [-30, 30], [-30, -8], [30, -4], [0, 34], [-14, 36], [14, 36]]) {
    boxes.push(B(x, z, 0.5, 0.5, 5, frame), B(x, z, 1.1, 1.1, 0.6, '#fff4c2', 5, 'neon', false));
  }
  for (const [x, z, s] of [[-42, -42, 1.2], [-20, 44, 1.1], [8, 46, 1], [42, -42, 1.2], [-6, 44, 1], [26, 40, 1.1], [-40, 34, 1.2], [40, 30, 1]]) boxes.push(...tree(x, z, s));
  boxes.push(...perimeter(50, 50, 2.5, '#9aa5b5', '#ffb02e'));
  return {
    id: 'lobby', name: 'Lobby', size: [100, 100], boxes,
    theme: { skyTop: '#4a9cff', skyHorizon: '#cfe8ff', ground: '#6fb35a', fogNear: 90, fogFar: 230 },
    spawn: { x: 0, y: 0, z: 14, yaw: 0 },
    wander: [[0, 12], [-10, 6], [10, 6], [-14, -12], [14, -12], [-20, 14], [20, 20], [0, 26], [-24, 0], [24, 2], [8, -8], [-30, -14], [30, -14]]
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
/* One clean style for every arena: light tiled blocks, a thin grey cap on walls,
   team colour only at the spawns. Heights stick to a few values (low cover 1.2,
   chest cover 1.6, walls 2.8, platforms 1.6 / 3.2) so the maps read at a glance. */
const PAL = { floor: '#e6e9ee', floor2: '#d8dde5', wall: '#f6f7f9', wall2: '#e8ebf0', trim: '#99a2af', A: '#3d8bff', B: '#ff5a52' };
function T(x, z, sx, sz, h, col, y0) { return B(x, z, sx, sz, h, col || PAL.wall, y0, 'tile'); }
/** a tiled block with a thin trim cap on top */
function W(x, z, sx, sz, h, y0, col) {
  const b = y0 || 0;
  return [T(x, z, sx, sz, h, col, b), B(x, z, sx + 0.06, sz + 0.06, 0.12, PAL.trim, b + h, 'smooth', false)];
}
function tStairs(x0, dir, c, width, steps, totalH, totalLen, alongZ, y0) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const h = (totalH / steps) * (i + 1), len = totalLen / steps, p = x0 + dir * (len * i + len / 2);
    out.push(alongZ ? T(c, p, width, len + 0.03, h, PAL.wall2, y0) : T(p, c, len + 0.03, width, h, PAL.wall2, y0));
  }
  return out;
}
function arenaShell(hx, hz, h) {
  return [B(0, 0, hx * 2, hz * 2, 0.03, PAL.floor, 0, 'tile', false),
    ...W(0, -hz - 1, hx * 2 + 4, 2, h), ...W(0, hz + 1, hx * 2 + 4, 2, h), ...W(-hx - 1, 0, 2, hz * 2, h), ...W(hx + 1, 0, 2, hz * 2, h)];
}
function spawnBase(z, dir, w, y0) {
  const col = dir < 0 ? PAL.A : PAL.B, y = y0 || 0;
  return [B(0, z, w, 7, 0.05, PAL.floor2, y, 'tile', false), B(0, z - dir * 3.5, w, 0.25, 0.07, col, y, 'neon', false)];
}
const faceCentre = (x, z) => Math.atan2(x, z);
function spots(list) { return list.map(([x, z, y]) => ({ x, z, y: y || 0, yaw: faceCentre(x, z) })); }

function mapArena() {
  const b = [...arenaShell(30, 30, 7)];
  for (const s of [-1, 1]) {
    b.push(...spawnBase(s * 26.5, -s, 24));
    b.push(...W(-8.5, s * 21.5, 7, 1, 2.8), ...W(8.5, s * 21.5, 7, 1, 2.8), ...W(0, s * 21.5, 3, 1, 1.2));
  }
  b.push(T(0, 0, 10, 10, 1.6, PAL.wall2), ...tStairs(-9, 1, 0, 4, 3, 1.6, 4), ...tStairs(9, -1, 0, 4, 3, 1.6, 4));
  b.push(...W(0, 0, 4.4, 1, 1.2, 1.6));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.push(...W(sx * 13, sz * 9, 7, 1, 2.8), ...W(sx * 16, sz * 12.5, 1, 6, 2.8), ...W(sx * 6, sz * 15, 2, 2, 4.2));
  }
  for (const sx of [-1, 1]) b.push(...W(sx * 23, 0, 1, 10, 1.2), ...W(sx * 25.5, sx * 14, 3, 3, 1.6));
  return {
    id: 'arena', name: 'Arena', size: [60, 60], boxes: b,
    theme: { skyTop: '#3f8ff0', skyHorizon: '#d3e8ff', ground: '#cfd6df' },
    spawns: { a: teamSpawns(-26.5, Math.PI, 5, 3.6), b: teamSpawns(26.5, 0, 5, 3.6),
      ffa: spots([[-20, -20], [20, -20], [-20, 20], [20, 20], [-26, 0], [26, 0], [0, -26], [0, 26]]) },
    waypoints: [[0, -3, 1.6], [0, 3, 1.6], [-9, 0], [9, 0], [0, -12], [0, 12], [-13, 0], [13, 0], [-20, -15], [20, -15], [-20, 15], [20, 15],
      [-26, -5], [26, 5], [-6, -20], [6, 20], [-12, -18], [12, 18]]
  };
}

function mapBridges() {
  const b = [...arenaShell(32, 36, 8)];
  for (const s of [-1, 1]) {
    b.push(T(0, s * 29, 64, 14, 3.2, PAL.wall2));                 // raised spawn deck
    b.push(...spawnBase(s * 31, -s, 30, 3.2));
    b.push(...W(-11, s * 22.6, 18, 0.8, 1.0, 3.2), ...W(11, s * 22.6, 18, 0.8, 1.0, 3.2));
    b.push(...tStairs(s * 22, -s, 0, 4, 6, 3.2, 6, true));       // stairs down the middle
  }
  for (const sx of [-1, 1]) {
    b.push(T(sx * 14, 0, 4, 44.2, 0.4, PAL.wall2, 2.8));          // bridge (clearance underneath)
    b.push(...W(sx * 16.2, 0, 0.4, 44, 0.9, 3.2));
    for (const z of [-9, 9]) b.push(T(sx * 14, z, 1.4, 1.4, 2.8, PAL.wall));
  }
  b.push(...W(0, 0, 8, 1, 1.6), ...W(-5, -9, 1, 4, 2.8), ...W(5, 9, 1, 4, 2.8), ...W(-24, -6, 6, 1, 1.2), ...W(24, 6, 6, 1, 1.2));
  b.push(...W(-26, 10, 2.5, 2.5, 1.6), ...W(26, -10, 2.5, 2.5, 1.6), ...W(0, -15, 3, 1, 1.2), ...W(0, 15, 3, 1, 1.2));
  return {
    id: 'bridges', name: 'Bridges', size: [64, 72], boxes: b,
    theme: { skyTop: '#357fe6', skyHorizon: '#cfe4fb', ground: '#c9d1db', fogNear: 80, fogFar: 230 },
    spawns: { a: teamSpawns(-30, Math.PI, 5, 3.6).map(s => Object.assign(s, { y: 3.2 })), b: teamSpawns(30, 0, 5, 3.6).map(s => Object.assign(s, { y: 3.2 })),
      ffa: spots([[-24, -28, 3.2], [24, -28, 3.2], [-24, 28, 3.2], [24, 28, 3.2], [-26, 0], [26, 0], [-8, -14], [8, 14]]) },
    waypoints: [[0, 0], [-14, -10, 3.2], [14, 10, 3.2], [-14, 10, 3.2], [14, -10, 3.2], [-24, 0], [24, 0], [-8, -14], [8, 14],
      [0, -19], [0, 19], [-20, -28, 3.2], [20, 28, 3.2]]
  };
}

function mapCrossfire() {
  const b = [...arenaShell(32, 32, 8)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.push(...W(sx * 15, sz * 15, 13, 13, 6.5, 0, PAL.wall2));      // four solid blocks around a plus of streets
    b.push(...W(sx * 8.9, sz * 13, 1.2, 3, 1.4));                    // doorstep cover on the plaza side
  }
  for (const s of [-1, 1]) {
    b.push(...spawnBase(s * 27.5, -s, 16));
    b.push(...W(-4.5, s * 20, 5, 1, 1.4), ...W(4.5, s * 20, 5, 1, 1.4));
    b.push(...W(s * 26, 0, 1, 6, 1.4), ...W(s * 26.5, s * 24, 3, 3, 1.6));
  }
  b.push(T(0, 0, 6, 6, 1.6, PAL.wall2), ...tStairs(-5, 1, 0, 3, 3, 1.6, 2), ...tStairs(5, -1, 0, 3, 3, 1.6, 2));
  b.push(...W(0, -9, 1, 4, 2.8), ...W(0, 9, 1, 4, 2.8));
  return {
    id: 'crossfire', name: 'Crossfire', size: [64, 64], boxes: b,
    theme: { skyTop: '#4a92ee', skyHorizon: '#dbe9fa', ground: '#cdd4de' },
    spawns: { a: teamSpawns(-27.5, Math.PI, 5, 3), b: teamSpawns(27.5, 0, 5, 3),
      ffa: spots([[-27, -28], [27, -28], [-27, 28], [27, 28], [-27, -8], [27, 8], [-4, -26], [4, 26]]) },
    waypoints: [[0, 0, 1.6], [-5, -5], [5, 5], [-5, 5], [5, -5], [0, -16], [0, 16], [-26, 0], [26, 0], [-26, -20], [26, 20],
      [-16, 0], [16, 0], [0, -26], [0, 26]]
  };
}

function mapCourtyard() {
  const b = [...arenaShell(30, 30, 7)];
  for (const s of [-1, 1]) {
    b.push(...spawnBase(s * 26.5, -s, 22));
    b.push(...W(-6, s * 21, 6, 1, 2.8), ...W(6, s * 21, 6, 1, 2.8));
    // arcade: a roofed walkway on each side of the yard
    for (const x of [-22, -14, 14, 22]) b.push(T(x, s * 13, 1.2, 1.2, 4, PAL.wall));
    b.push(T(-18, s * 13, 10, 2.4, 0.5, PAL.wall2, 4), T(18, s * 13, 10, 2.4, 0.5, PAL.wall2, 4));
    b.push(...W(-18, s * 16, 6, 1, 1.2), ...W(18, s * 16, 6, 1, 1.2));
  }
  b.push(T(0, 0, 12, 12, 1.2, PAL.wall2), T(0, 0, 6, 6, 0.6, PAL.floor2, 1.2), ...W(0, 0, 1.6, 1.6, 2.4, 1.8));
  b.push(...tStairs(-9, 1, 0, 4, 2, 1.2, 3), ...tStairs(9, -1, 0, 4, 2, 1.2, 3), ...tStairs(-9, 1, 0, 4, 2, 1.2, 3, true), ...tStairs(9, -1, 0, 4, 2, 1.2, 3, true));
  for (const sx of [-1, 1]) b.push(...W(sx * 25, 0, 1, 8, 1.4), ...W(sx * 12, 0, 1, 4, 1.6));
  return {
    id: 'courtyard', name: 'Courtyard', size: [60, 60], boxes: b,
    theme: { skyTop: '#3d8de8', skyHorizon: '#e4eefb', ground: '#d3d9e2' },
    spawns: { a: teamSpawns(-26.5, Math.PI, 5, 3.4), b: teamSpawns(26.5, 0, 5, 3.4),
      ffa: spots([[-22, -22], [22, -22], [-22, 22], [22, 22], [-27, 6], [27, -6], [-8, -24], [8, 24]]) },
    waypoints: [[-4, 0, 1.2], [4, 0, 1.2], [-9, -9], [9, 9], [-9, 9], [9, -9], [-18, -9], [18, 9], [-18, 9], [18, -9], [-26, 0], [26, 0],
      [0, -18], [0, 18], [-22, -22], [22, 22]]
  };
}

const MAPS = {
  lobby: buildLobby(),
  range: buildRange(),
  arenas: [mapArena(), mapBridges(), mapCrossfire(), mapCourtyard()]
};
MAPS.byId = {};
for (const m of MAPS.arenas) MAPS.byId[m.id] = m;
