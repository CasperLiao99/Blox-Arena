/* =====================================================================
   rbx_worker.js — a map's scripts on the game's server (their ask,
   2026-12-22, as Roblox's: a game's Scripts run once, on its server, for
   everyone in it). server.js starts one of these, a thread of its own,
   for each lobby and each match on a map with scripts: a script that
   hangs, or eats all its memory, takes nobody else's game with it. In
   here is the server's world of Instances (rbx.js VM, made from the map
   by rbx_map.js; a page playing alone makes its own: rbx_game.js), who's
   in it, and what their games have to be told (rbx_net.js).
     What server.js says to it, by its k:
       join   someone's game has the map up: who they are, how they are
              (see: they only watch)
       leave  they're gone again
       t      up to 30 times a second: who's where, how healthy, in which
              body (each round's a new one), the match's phase
       m      what their game sent: a RemoteEvent, a hand on a prompt
       o      where the parts that aren't Anchored have got to, by the
              game of whoever has that job (owner)
       chat   something somebody said;  stop
     What it says back (at least once a second, or it's taken for hung):
       to     a list of changes for these players' games
       hp, mhp, kick, spawn   what a script wants of somebody. server.js
              does it, by the match's own rules, and the next t says what
              came of it (q counts them: what it said before it had heard
              the last one doesn't count any more)
       out    a line for Output
     There's no physics here: what isn't Anchored falls in the players'
   games, and one of them says where it went (as on Roblox, where a
   player's computer works out the parts near them). A Rig that's told to
   walk goes straight there, on what's under it, till something's in its
   way.
     Lengths are studs; the game's own, units of 2 studs, where it says so.
   ===================================================================== */
'use strict';
const { parentPort, workerData } = require('worker_threads'), fs = require('fs'), path = require('path');

/** the map's own classes, its materials, a theme's light: out of the page's files, between their marks, as server.js reads them */
const ENG = (() => {
  const file = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), cut = (s, a, b) => s.slice(s.indexOf(a) + a.length, s.indexOf(b)), src = file('instances.js');
  const X = new Function(cut(src, '/*SHARED*/', '/*SHAREDEND*/') + '\nconst INST_SCHEMA = instExpand(' + cut(src, '/*SCHEMA*/', '/*END*/') + ');\nconst INST_K = instCleanWith(INST_SCHEMA);\n'
    + cut(src, '/*LABELS*/', '/*LABELSEND*/') + '\nreturn { INST_SCHEMA, INST_K, INST_UI, instLabel, INST_LEN, INST_IMG_BUILTIN, RIG_PARTS, RIG_JOINTS, RIG_BODY, RIG_ROLE, rigCols, rigList, svcs: INST_K.svcs };')();
  X.MAT_LIST = new Function(/const MAT_LIST = \[[\s\S]*?\];/.exec(file('matlib.js'))[0] + '\nreturn MAT_LIST;')();
  X.litOfTheme = new Function(cut(file('lighting.js'), '/*OFTHEME*/', '/*OFTHEMEEND*/') + '\nreturn litOfTheme;')();
  return X;
})();
const L = require('./luau.js'), T = require('./rbx_types.js'), R = require('./rbx.js'), B = require('./rbx_lib.js'), M = require('./rbx_map.js')(ENG, L, T, R, B), N = require('./rbx_net.js');

const say = m => parentPort.postMessage(m), clock = () => performance.now(), r2 = n => Math.round(n * 100) / 100, r3 = n => Math.round(n * 1000) / 1000;
const { def, match, sides } = workerData;          // (sides: a match's, but FFA's: 'blue', 'red' ...)
const FRAME = 1000 / 60, SEND = 50;          // ms: a script's frame (Heartbeat); how often what only changed goes out (an event: at once)
const GRAV = 196.2, STEP = 2.2;              // studs: a Rig's fall, how high it steps up or down
/** how long the game's sounds are, seconds (audio.js; the ones it makes up as it plays them: about 0.4) */
const SOUNDS = { hit: 0.104, headshot: 0.575, jump: 0.235, airjump: 0.287, land: 0.131, slide: 1.019, equip: 0.444, throw: 0.34, pin: 0.287, boom: 2.691, flash: 0.81, ak: 0.836, shotgun: 0.836, sniper: 1.776, g17: 0.444, mp: 0.313, revolver: 0.914, fist: 0.183, knife: 0.235 };
const SOUND_IDS = new Set(ENG.INST_SCHEMA.Sound.p.find(x => x[0] === 'sid')[2]);

let phase = '', nth = 0, last = clock(), sent = 0, cost = 0, timer = null, owner = null, ownT = 0, over = false;
/* a body: { m (its Character or the Rig's Model), h (its Humanoid), up, x, y, z, yaw (units), vx, vy, vz (studs a second), on (its feet on
   something), goal (where it's told to walk), st, stT, spd (what its Humanoid was told last: rbx_lib.js told) } and
     a player's: i (its number in the game), p (its Player), see (it only watches), key (which body; want: which it should be), god, q, qs, n, at
     a Rig's: rig, hp0 (its Health standing up), rs (seconds till it does), home, t, near, nearT, moved, still */
const who = new Map(), rigs = [], playing = new Set(), jumped = [];

// ================================================================ Output
let lines = 0, lineT = 0;
function out(kind, text, o, line) {
  const now = clock();
  if (now - lineT > 1000) { if (lines > 60) say({ k: 'out', kind: 'info', text: `(and ${lines - 60} lines more)`, src: 'Server' }); lines = 0; lineT = now; }
  if (++lines <= 60) say({ k: 'out', kind, text: String(text).slice(0, 2000), src: 'Server' + (o ? ` - ${L.dec(o.name)}${line ? ':' + line : ''}` : '') });
}
let oopses = 0;
/** a mistake of this file's own, not of a script's */
function oops(e) { if (oopses++ < 5) { console.error('a map\'s scripts:', e); out('error', 'The game had a problem running this map\'s scripts: ' + (e && e.message), null, 0); } }

// ================================================================ what a script asks of the game (rbx_lib.js: vm.host)
const fin = v => Math.max(-1e9, Math.min(1e9, v)), ok3 = v => Number.isFinite(v.x + v.y + v.z);
const host = {
  now: () => Date.now(),
  health(h, v, was) {
    const b = h.parent && h.parent.ag;
    if (!b || b.h !== h) return undefined;          // (nobody's: only a number)
    if (b.rig) { if (v <= 0) { b.up = false; b.t = 0; b.goal = null; b.vx = b.vy = b.vz = 0; } return undefined; }
    if (!b.up) return v > 0 ? false : undefined;
    if ((match && phase !== 'fight') || (v < was && b.god)) return false;
    b.q++;
    if (v <= 0) b.up = false;
    say({ k: 'hp', i: b.i, b: b.key, v: fin(v), was: fin(was), q: b.q });
    return undefined;
  },
  kick: (p, why) => { if (p.nid !== undefined) say({ k: 'kick', i: p.nid, why: L.dec(why || '') }); },
  /** Player:LoadCharacter: a new body here at once, so the next line has it; the game's own follows (row: skip) */
  spawn(p) { const b = who.get(p.nid); if (!b || b.p !== p || !b.key) return; b.up = true; b.skip = true; b.q++; body(b, b.full); say({ k: 'spawn', i: b.i, q: b.q }); },
  move(m, part, c) {
    const b = m.ag;
    if (!b || !b.up || !ok3(c)) return false;
    const f = M.feetOf(part, c);
    b.x = f.x; b.y = f.y; b.z = f.z;
    if (f.yaw !== null) b.yaw = f.yaw;
    if (b.rig) { b.home = { x: f.x, y: f.y, z: f.z, yaw: b.yaw }; b.vy = 0; b.moved = true; b.still = false; b.near = null; }
    else { b.n++; net.event({ k: 'do', to: b.p, m: ['do', 'move', r3(f.x), r3(f.y), r3(f.z), f.yaw === null ? null : r3(f.yaw)] }); }
    stand(b);
    return true;
  },
  walk(h, p, part, dir) {
    const b = h.parent && h.parent.ag, v = l => [r3(l.x), r3(l.y), r3(l.z)];
    if (!b || !ok3(p || dir)) return;
    b.goal = p ? { h, p, part, t: 0 } : dir.len() > 0.01 ? { h, dir } : null;
    if (b.rig) b.still = false; else net.event({ k: 'do', to: b.p, m: ['do', 'walk', p ? v(p) : null, part && part.id !== null ? part.id : null, p ? null : v(dir)] });
  },
  speed: (o, k) => { const b = o.char && o.char.ag; return !b ? undefined : k === 'AssemblyLinearVelocity' ? T.v3(b.vx, b.vy, b.vz) : T.O3; },
  /** a push goes out as the property it is: each game does it to what's its own (a player's body, the parts that fall). A Rig's is here */
  push(o, k, v) {
    const b = o.char && o.char.ag;
    if (!b || k !== 'AssemblyLinearVelocity' || !ok3(v)) return;
    b.vx = v.x; b.vy = v.y; b.vz = v.z;
    if (b.rig) { b.on = v.y <= 1; b.fly = !b.on; b.still = false; } else net.hurry = true;
  },
  /** how long a Sound is: there's nothing to hear here, but a script may wait for its end */
  act(o, name) {
    if (!o.is('Sound')) return;
    playing.delete(o);
    if (name !== 'Play' && name !== 'Resume') return;
    const id = L.dec(o.val('SoundId')).replace(/^rbxassetid:\/\/|^rbxasset:\/\/sounds\//, '');
    if (id === 'none' || !SOUND_IDS.has(id)) return;
    o.len = SOUNDS[id] || 0.4;
    if (name === 'Play') o.run = 0;
    playing.add(o);
  }
};

// ================================================================ the world
const vm = new R.VM({ side: 'server', out, host });
{
  const t = def.tree, light = {};
  for (const [k, , , d] of ENG.INST_SCHEMA.Lighting.p) light[k] = d;
  // (as the page has it: rbx_game.js defOf. No Rigs in a match: its sides and its count are its own)
  const D = Object.assign({}, def, { light: def.light || ENG.litOfTheme(def.theme, light), rigs: match ? [] : def.rigs || [], tree: Object.assign({}, t, { r: match ? [] : t.r }) });
  if (match && def.inRigs > 0) D.boxes = def.boxes.slice(0, Math.max(0, def.boxes.length - def.inRigs));          // (nor what's in one: mapstore.js norm)
  M.build(vm, D).rigs.forEach((m, i) => rig(m, D.rigs[i]));
}
vm.hooks.push({
  set(o, k) {
    if (!o.is('Humanoid')) return;
    const b = o.parent && o.parent.ag;
    if (!b || b.h !== o) return;
    if (k === 'Jump' && o.p.Jump) { jumped.push(o); net.hurry = true; if (b.rig && b.on && b.up) { b.vy = Math.sqrt(2 * GRAV * Math.max(0, o.val('UseJumpPower') ? o.val('JumpPower') ** 2 / 2 / GRAV : o.val('JumpHeight'))); b.on = false; b.still = false; } }
    else if (k === 'MaxHealth' && !b.rig && !b.mute) { b.q++; say({ k: 'mhp', i: b.i, b: b.key, v: fin(o.val('MaxHealth')), q: b.q }); }
  },
  // (a Rig a script copied into the Workspace; one it took away)
  top(o, was, now) {
    if (!o.body) return;
    if (now === vm.workspace && !o.ag && !match) vm.defer(() => { if (!o.dead && !o.ag && o.top === vm.workspace) rig(o, null); });
    else if (was === vm.workspace && o.ag && o.ag.rig) { const i = rigs.indexOf(o.ag); if (i >= 0) rigs.splice(i, 1); o.ag = null; }
  }
});
/** the lists on their way to their games: the same one for several goes once */
const post = [], net = new N.Server(vm, (p, l) => { const c = post[post.length - 1]; if (c && c.l === l) c.i.push(p.nid); else post.push({ l, i: [p.nid] }); net.hurry = true; }, false);

/** a Rig's Model: its body. r: the map's own word on it (its RespawnTime); null: one a script made */
function rig(m, r) {
  const h = m.kid('Humanoid'), q = m.kids.find(x => x.std === M.ROOT && x.char === m);
  if (!h || !q) return;
  const f = M.feetOf(q, B.cfOf(q)), b = { rig: true, m, h, up: h.val('Health') > 0, x: f.x, y: f.y, z: f.z, yaw: f.yaw || 0, vx: 0, vy: 0, vz: 0, on: true, goal: null, st: 'Running', stT: 0, spd: 0,
    hp0: h.val('Health') || h.val('MaxHealth'), rs: r ? (Number.isFinite(r.rs) ? r.rs : 3) : 0, t: 0, near: null, nearT: 0, moved: false, still: !!r };
  b.home = { x: b.x, y: b.y, z: b.z, yaw: b.yaw };
  m.ag = b;
  rigs.push(b);
}
const stand = b => { if (b.m && !b.m.dead) M.stand(b.m, M.feet(b.x, b.y, b.z, b.yaw)); };
/** b has a new body: its Character, as healthy as they are now ([Health, MaxHealth]) */
function body(b, [hp, mhp]) {
  b.goal = null; b.vx = b.vy = b.vz = 0; b.on = true;
  const m = M.character(vm, b.p.name, { id: '~c' + (++nth), hp, mhp, dn: b.dn, col: b.col }, M.feet(b.x, b.y, b.z, b.yaw)), h = m.kid('Humanoid'), S = vm.service('StarterPlayer');
  for (const [k, f] of [['WalkSpeed', 'CharacterWalkSpeed'], ['JumpHeight', 'CharacterJumpHeight'], ['JumpPower', 'CharacterJumpPower'], ['UseJumpPower', 'CharacterUseJumpPower']]) h.set(k, S.val(f));
  h.games = true;          // (how healthy: their games have it from the game itself: rbx_net.js)
  b.m = m; b.h = h; m.ag = b; b.st = 'Running'; b.spd = 0;
  N.newChar(vm, b.p, m);
}

// ================================================================ what server.js says
/** how someone is now, by the game (server.js rbRow): what's changed of it. b: which body; a: up; h, m: Health, MaxHealth; g: nothing hurts them;
    q: the last hp, mhp, spawn it had heard of then; d: where they are, as their game sends it; n: how often a script had moved them by then */
function row(b, r) {
  if (r.g !== undefined) b.god = !!r.g;
  if (r.q !== undefined) b.qs = r.q;
  if (r.m !== undefined) b.full = [r.m, r.m];
  if (r.a !== undefined) b.alive = !!r.a;
  if (r.h !== undefined) b.hp = r.h;
  if (r.b !== undefined) b.want = r.b;
  if (r.d && (r.n | 0) >= b.n && r.d.every(Number.isFinite)) {
    const d = r.d, x = b.x, y = b.y, z = b.z, dx = d[0] - x, dy = d[1] - y, dz = d[2] - z, far = Math.hypot(dx, dy, dz) * 2;
    // (somebody quick is past a thin part between two of their places: on the way there too)
    if (b.m && b.up && vm.touchy.size && far > 0.9 && far < 16) for (let i = 1, n = Math.min(6, Math.ceil(far / 0.9)); i < n; i++) { b.x = x + dx * i / n; b.y = y + dy * i / n; b.z = z + dz * i / n; stand(b); B.touches(vm); }
    b.x = d[0]; b.y = d[1]; b.z = d[2]; b.vx = d[3] * 2; b.vy = d[4] * 2; b.vz = d[5] * 2; b.yaw = d[6]; b.on = !!(d[8] & 1); b.at = clock();
    if (b.m && b.up) stand(b);
  }
  if (b.qs < b.q) return;          // (from before it heard what a script did last: what's come of that is on its way)
  if (b.want !== b.key) {
    const skip = b.skip;
    b.key = b.want; b.skip = false;
    if (b.alive && !skip) { b.up = true; body(b, [b.hp, b.full[0]]); return; }
  } else b.skip = false;          // (a LoadCharacter that came to nothing: not in this phase)
  if (!b.m) return;
  const h = b.h, v = b.alive ? b.hp : 0;
  if (h.dead) return;
  if (h.val('MaxHealth') !== b.full[0]) { b.mute = true; h.p.MaxHealth = b.full[0]; h.changed('MaxHealth'); b.mute = false; }
  if (h.val('Health') !== v && (v <= 0 || !h.deadNow)) B.hurt(h, v);
  b.up = b.alive;
}
const HEAR = {
  join(m) {
    if (who.has(m.i)) HEAR.leave(m);
    const b = { i: m.i, see: !!m.see, p: null, dn: m.dn, col: m.col, staff: !!m.staff, key: '', want: '', m: null, h: null, up: false, alive: false, god: false, hp: 0, full: [100, 100], q: 0, qs: 0, n: 0, at: clock(), skip: false,
      x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, on: true, goal: null, st: 'Running', stT: 0, spd: 0 };
    who.set(m.i, b);
    if (b.see) { b.p = { nid: m.i }; net.join(null, b.p); }
    else {
      b.p = N.addPlayer(vm, { name: m.name, id: m.uid, dn: m.dn, team: m.team });
      b.p.nid = m.i;
      net.join(b.p);          // (their Character: with the first word of where they are, row)
    }
    for (const g of rigs) if (g.moved || g.away) net.event({ k: 'b', to: b.p, m: spot(g) });
  },
  leave(m) {
    const b = who.get(m.i);
    if (!b) return;
    who.delete(m.i);
    if (owner === b) owner = null;
    if (b.see) net.leave(b.p); else N.dropPlayer(vm, b.p);
  },
  t(m) {
    if (m.ph !== undefined) phase = m.ph;
    for (const r of m.l) { const b = who.get(r.i); if (b && !b.see) row(b, r); }
  },
  m(m) {
    const b = who.get(m.i);
    if (!b || b.see) return;
    // (['g', a Rig, its Health]: somebody's shot it. Only the Owner and admins have weapons in a lobby)
    for (const x of m.l) if (Array.isArray(x) && x[0] === 'g') { const o = b.staff && net.get(x[1]), g = o && o.ag; if (g && g.rig && Number.isFinite(x[2]) && x[2] < g.h.val('Health')) g.h.set('Health', x[2]); } else net.got(b.p, x);
  },
  /** [id, x, y, z, qx, qy, qz, qw] of each part that's moved by itself, studs. Nobody's told: Roblox's physics tells nobody either */
  o(m) {
    const b = who.get(m.i);
    if (!b || b !== owner) return;
    for (const a of m.l) {
      if (!Array.isArray(a) || a.length !== 8 || !a.every((n, i) => i === 0 || (Number.isFinite(n) && Math.abs(n) < 1e6))) continue;
      const q = net.get(a[0]);
      if (q && q.is('BasePart') && !q.char && q.top === vm.workspace && !B.asm(q).some(x => x.val('Anchored'))) q.p.CFrame = T.ofQuat(a[1], a[2], a[3], a[4], a[5], a[6], a[7]);
    }
  },
  chat(m) { const b = who.get(m.i); if (b && !b.see) b.p.fire('Chatted', L.enc(m.text)); },
  stop() {
    over = true;
    clearTimeout(timer);
    vm.stop();          // (game:BindToClose)
    send();
    parentPort.close();
  }
};

// ================================================================ its frames
/** a Rig: down till it stands up again; walking where it's told, falling */
function walk(b, dt, now) {
  const h = b.h, root = b.m.kids.find(q => q.std === M.ROOT && q.char === b.m);
  if (!b.up) {
    b.t += dt;
    if (b.rs > 0 && b.t > b.rs && B.headOn(b.m)) { const o = b.home; b.up = true; b.x = o.x; b.y = o.y; b.z = o.z; b.yaw = o.yaw; b.on = true; b.moved = true; b.still = false; stand(b); B.hurt(h, Math.min(b.hp0, h.val('MaxHealth'))); }
    return;
  }
  if (!root || root.val('Anchored')) { b.vx = b.vz = b.vy = 0; b.still = true; return; }
  const way = b.goal && B.way(b.goal, b.x * 2, b.z * 2, dt, 0.7);
  if (!way) b.goal = null;
  if (!way && b.still && now - b.nearT < 500) return;
  if (!b.near || now - b.nearT > 500) {
    b.nearT = now;
    b.near = [...vm.parts].filter(p => { if (p.char || !p.val('CanCollide')) return false; const s = B.solid(p); return Math.abs(s.c.x - b.x * 2) < s.r + 16 && Math.abs(s.c.z - b.z * 2) < s.r + 16; });
  }
  const hit = (x, y, z, dx, dy, dz, l) => { let t = l; for (const p of b.near) { const r = p.dead ? null : B.ray(B.solid(p), { x, y, z }, { x: dx, y: dy, z: dz }, t); if (r) t = r.t; } return t; };
  let x = b.x * 2, y = b.y * 2, z = b.z * 2;
  const was = [x, y, z, b.yaw];
  if (b.on && !b.fly) { const v = way ? Math.max(0, h.val('WalkSpeed')) : 0; b.vx = way ? way.x * v : 0; b.vz = way ? way.z * v : 0; }
  if (way && h.val('AutoRotate')) { let d = Math.atan2(-way.x, -way.z) - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b.yaw += d * Math.min(1, dt * 10); }
  const go = Math.hypot(b.vx, b.vz), s = go * dt;
  if (s > 1e-4) {
    const dx = b.vx / go, dz = b.vz / go;
    if (Math.min(hit(x, y + STEP + 0.3, z, dx, 0, dz, 1 + s), hit(x, y + 4.4, z, dx, 0, dz, 1 + s)) < 1 + s) b.vx = b.vz = 0; else { x += dx * s; z += dz * s; }
  }
  // (what's under it; the ground is at 0 everywhere)
  const top = Math.max(0, y + STEP + 0.2 - hit(x, y + STEP + 0.2, z, 0, -1, 0, STEP + 0.4 + STEP + Math.max(0, -b.vy * dt)));
  if (b.on && y - top <= STEP) { y = top; b.vy = 0; }
  else {
    b.vy -= GRAV * dt; y += b.vy * dt; b.on = false;
    if (y <= top && b.vy <= 0) { y = top; b.vy = 0; b.on = true; b.fly = false; }
  }
  b.x = x / 2; b.y = y / 2; b.z = z / 2;
  const same = Math.abs(x - was[0]) + Math.abs(y - was[1]) + Math.abs(z - was[2]) + Math.abs(b.yaw - was[3]) < 1e-3;
  if (!same) { b.moved = true; b.away = true; stand(b); }
  else if (b.moving) b.moved = true;          // (stopped: told once more, standing)
  b.moving = !same;
  b.still = same && b.on;
}
const spot = b => ['b', b.m.id, r2(b.x), r2(b.y), r2(b.z), r2(b.yaw), r2(b.vx), r2(b.vy), r2(b.vz), b.on ? 1 : 0];
function step() {
  timer = null;
  if (over) return;
  const now = clock(), dt = Math.min((now - last) / 1000, 0.5);
  last = now;
  try {
    for (const b of rigs) walk(b, dt, now);
    for (const b of who.values()) if (b.goal && !B.way(b.goal, b.x * 2, b.z * 2, dt, 1.2)) b.goal = null;
    for (const l of [rigs, who.values()]) for (const b of l) if (b.h && !b.h.dead) { const v = Math.hypot(b.vx, b.vz); B.told(b, [b.h], { up: b.up, on: b.on, x: b.vx, y: b.vy, z: b.vz, go: b.up && v > 1 ? T.v3(b.vx / v, 0, b.vz / v) : T.O3 }, vm.time); }
    for (const o of [...playing]) {
      if (o.dead || !o.on) { playing.delete(o); continue; }
      o.run = (o.run || 0) + dt * Math.max(0.01, o.val('PlaybackSpeed'));
      if (o.run < o.len) continue;
      if (o.val('Looped')) { o.run %= o.len; o.fire('DidLoop', o.val('SoundId'), 1); continue; }
      playing.delete(o); o.on = false; o.at = 0; o.fire('Ended', o.val('SoundId'));
    }
    vm.step(dt);
    if (now - ownT > 1000) { ownT = now; pick(now); say({ k: 'up' }); }
    if (net.hurry || now - sent >= SEND) send();
  } catch (e) { oops(e); }
  cost = clock() - now;
  plan();
}
/** whose game says where the loose parts have got to: the first that's been heard of lately (a hidden tab says nothing) */
function pick(now) {
  if (owner && now - owner.at < 2500) return;
  const b = [...who.values()].find(x => !x.see && x.key && now - x.at < 1500);
  if (!b || b === owner) return;
  if (owner) net.event({ k: 'own', to: owner.p, m: ['own', 0] });
  owner = b;
  net.event({ k: 'own', to: b.p, m: ['own', 1] });
}
/** what's changed, to their games */
function send() {
  if (vm.jolted.size) B.settleAll(vm);
  for (const b of rigs) if (b.moved && !b.m.dead && b.m.id !== null) { b.moved = false; net.push({ k: 'b', m: spot(b) }); }
  net.flush();
  // (when it was so, by this world's clock: what moves is drawn a moment behind it, evenly: rbx_game.js)
  const z = ['z', Math.round(vm.time * 1000)];
  for (const c of post.splice(0)) say({ k: 'to', i: c.i, s: JSON.stringify([z, ...c.l]) });
  sent = clock(); net.hurry = false;
  for (const h of jumped.splice(0)) h.p.Jump = false;
}
const FRAMES = ['Heartbeat', 'Stepped', 'PreSimulation', 'PostSimulation'];
/** when the next frame is: 60 a second while something goes by frames; else once the next script that waits is due (four a second at least).
    Never more than half its time: other people's games are on this computer too */
function plan() {
  if (over) return;
  clearTimeout(timer);
  const since = clock() - last, s = vm.sleep[0];
  let w = 250;
  if (vm.tweens.size || playing.size || rigs.some(b => (b.up ? !b.still || b.goal : b.rs > 0 && b.t <= b.rs)) || FRAMES.some(k => vm.run_.heard(k))) w = FRAME;
  else if (vm.touchy.size) w = 1000 / 30;
  if (net.ops.length) w = Math.min(w, net.hurry ? FRAME : SEND);
  if (s) w = Math.min(w, Math.max(FRAME, (s.at - vm.time) * 1000));
  timer = setTimeout(step, Math.max(1, w - since, cost));
}

// ================================================================ begun: its scripts first, then who's there comes in
for (const k of sides || []) N.team(vm, k);
vm.drain();
for (const q of vm.game.all()) if (q.auto && (q.top === vm.workspace || q.top.cls.name === 'SoundService')) q.set('Playing', true);
vm.drain();
parentPort.on('message', m => {
  if (over || !HEAR[m.k]) return;
  try { HEAR[m.k](m); if (over) return; vm.drain(); if (net.hurry) send(); } catch (e) { oops(e); }
  plan();
});
plan();
