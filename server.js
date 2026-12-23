/* =====================================================================
   server.js — Web Rivals online. Serves the game and runs its servers
   (rooms of up to 12 players, filled like Roblox's: you join the fullest
   one that has space, or a new one opens). Players in a server see each
   other in the lobby and share one chat. The queue pads and the matches
   they start are run here too: online, a match is real players only.
   Also kept here: friends and private servers (Roblox's, below), and the website's pages (/home,
   /profile/<name>, /friends, /private-server, /account: game/site.js).
   Plain Node, nothing to install.

     node server.js [port] [--open]     (port: 8080, or PORT as cloud hosts set it)

   Online for everyone: Publish.bat puts these files on GitHub, and Render
   (render.com) runs this server from there, updating it on every publish.
   ===================================================================== */
'use strict';
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), zlib = require('zlib'), { Worker } = require('worker_threads');

const ROOT = __dirname;
const PORT = +(process.env.PORT || process.argv.slice(2).find(a => /^\d+$/.test(a)) || 8080);
const MAX_PLAYERS = 12;
const TICK_MS = 1000 / 30;          // everyone's new positions go out 30 times a second (each game sends 20: net.js NET_SEND)
const MAX_MSG = 4096;               // bytes; nothing the game sends is near this
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

// ------------------------------------------------------------------ files
// only what the game itself loads: index.html and game/*.js (the models, Blender files and
// this server stay private)
const MAX_CONNS = 600;               // players at once on this server (50 full servers)
// the Sounds folder, packed into game/sounds_data.js first when it changed (Render has no Sounds
// folder: it gets the pack that Publish.bat made)
try { if (fs.existsSync(path.join(ROOT, 'tools', 'build_sounds.js'))) require('./tools/build_sounds.js').build(false); } catch (e) { console.log('sounds: ' + e.message); }
const GAME_FILES = ['index.html'].concat(fs.readdirSync(path.join(ROOT, 'game')).filter(f => /^[\w-]+\.js$/.test(f)).sort().map(f => 'game/' + f));
/** this build of the game: one hash of every file it loads. A game opened from another build (the
    server was updated while it was open) loads the new one when it reconnects (net.js), the way
    Roblox moves you to an updated server. */
const VERSION = (() => {
  const h = crypto.createHash('sha1');
  for (const f of GAME_FILES) h.update(f).update(fs.readFileSync(path.join(ROOT, f)));
  return h.digest('hex').slice(0, 12);
})();
/* Each file is kept ready to send, gzipped, with an ETag: a game loaded before downloads only
   what changed since (the browser asks every time: Cache-Control no-cache), and the first load
   moves about a third of the bytes. Read again when the file changes on disk (local testing). */
const fileCache = new Map();
function fileEntry(file, st) {
  let e = fileCache.get(file);
  if (e && e.mtimeMs === st.mtimeMs && e.size === st.size) return e;
  let body = fs.readFileSync(file);
  // the page says which build it is (net.js compares it with the server's)
  if (path.basename(file) === 'index.html') body = Buffer.from(body.toString('utf8').replace('<!--GAME_VERSION-->', `<script>window.GAME_VERSION = '${VERSION}';</script>`));
  const tag = crypto.createHash('sha1').update(body).digest('base64').replace(/[^\w]/g, '').slice(0, 20);
  e = { mtimeMs: st.mtimeMs, size: st.size, body, gz: zlib.gzipSync(body), etag: `W/"${tag}"`, bare: tag };
  fileCache.set(file, e);
  return e;
}
for (const f of GAME_FILES) { const file = path.join(ROOT, f); fileEntry(file, fs.statSync(file)); }   // all ready before the first player
function serveFile(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); res.end(); return; }
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('ok ' + VERSION); return; }   // for the host's health check
  // (the game is at /play: / is the website's, Roblox's way. /index.html still opens it)
  // (/studio too: the game's page, opened as the Map Studio, the website's: game/studiopage.js)
  if (p === '/play' || p === '/studio') p = '/index.html';
  if (!/^\/(index\.html|game\/[\w-]+\.js)$/.test(p)) { res.writeHead(404); res.end('Not found'); return; }
  const file = path.join(ROOT, p);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    let e;
    try { e = fileEntry(file, st); } catch (er) { res.writeHead(500); res.end(); return; }
    const head = { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': 'no-cache', ETag: e.etag, Vary: 'Accept-Encoding' };
    const inm = String(req.headers['if-none-match'] || '');
    if (inm && inm.split(',').some(t => t.trim().replace(/^W\//, '').replace(/"/g, '') === e.bare)) { res.writeHead(304, head); res.end(); return; }
    const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    const body = gz ? e.gz : e.body;
    if (gz) head['Content-Encoding'] = 'gzip';
    head['Content-Length'] = body.length;
    res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

// ------------------------------------------------------------------ websocket (RFC 6455, text frames)
class Conn {
  constructor(socket) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.parts = []; this.partLen = 0; this.open = true;
    this.onmessage = null; this.onclose = null; this.seen = Date.now();
    this.max = null;            // (the most one message may hold, if not MAX_MSG: the Owner's and admins' Map Studio, sdMsg)
    socket.setNoDelay(true);
    socket.on('data', d => this.read(d));
    socket.on('close', () => this.gone());
    // the other side hung up without a goodbye (a closed tab): http sockets would otherwise stay
    // half-open, and the player would stay "in the server" until the next ping failed
    socket.on('end', () => { socket.destroy(); this.gone(); });
    socket.on('error', () => { socket.destroy(); this.gone(); });
  }
  read(d) {
    this.seen = Date.now();
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f;
      let len = b[1] & 0x7f, at = 2;
      if (!(b[1] & 0x80)) { this.close(1002); return; }            // a client must mask what it sends
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); at = 4; }
      else if (len === 127) { if (b.length < 10) return; if (b.readUInt32BE(2)) { this.close(1009); return; } len = b.readUInt32BE(6); at = 10; }
      if (len > (this.max ? this.max() : MAX_MSG)) { this.close(1009); return; }
      if (b.length < at + 4 + len) return;
      const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = b.subarray(at + 4 + len);
      if (op === 8) { this.close(1000); return; }
      if (op === 9) { this.frame(10, data); continue; }               // ping -> pong
      if (op !== 0 && op !== 1) continue;                             // pong, binary: not used
      this.parts.push(data); this.partLen += len;
      if (this.partLen > (this.max ? this.max() : MAX_MSG)) { this.close(1009); return; }
      if (fin) {
        const text = Buffer.concat(this.parts).toString('utf8');
        this.parts = []; this.partLen = 0;
        if (this.onmessage) this.onmessage(text);
      }
    }
  }
  frame(op, payload) {
    if (!this.open) return;
    const len = payload.length;
    const head = Buffer.alloc(len < 126 ? 2 : len < 65536 ? 4 : 10);
    head[0] = 0x80 | op;
    if (len < 126) head[1] = len;
    else if (len < 65536) { head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head[1] = 127; head.writeUInt32BE(len, 6); }
    this.socket.write(Buffer.concat([head, payload]));
  }
  send(obj) { this.frame(1, Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj))); }
  close(code) {
    if (!this.open) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code || 1000);
    this.frame(8, p);
    this.socket.end();
    this.gone();
  }
  gone() {
    if (this.dead) return;
    this.dead = true; this.open = false;
    if (this.onclose) this.onclose();
  }
}

// ------------------------------------------------------------------ servers (rooms) and players
const rooms = new Map();
const psRooms = new Map();            // a private server's owner (account key) -> its server while it runs
let nextRoom = 1, nextId = 1;

/** the one asked for if it has space, else the fullest with space (as Roblox fills servers), else a
    new one. Never a private server: those are joined only as their owner allows (psRoom). An FFA
    server only when it's the one asked for (the link dropped in one: back into it) */
function pickRoom(want) {
  const w = rooms.get(want);
  if (w && !w.ps && w.players.size < MAX_PLAYERS) return w;
  let best = null;
  for (const r of rooms.values()) if (!r.ps && !r.ffa && r.players.size < MAX_PLAYERS && (!best || r.players.size > best.players.size)) best = r;
  return best || newRoom();
}
/** a new server: public, or a private server (ps: its owner's account key; their name, its name), or an
    FFA server (ffa: see "FFA servers") */
function newRoom(ps, psName, psOwner, ffa) {
  const r = { id: nextRoom++, players: new Map() };
  if (ps) { r.ps = ps; r.psName = psName; r.psOwner = psOwner; psRooms.set(ps, r); }
  if (ffa) r.ffa = { at: 0, mt: null };
  rooms.set(r.id, r);
  return r;
}
const cleanName = n => String(n || '').replace(/[^\w ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Guest';
const HEX = /^#[0-9a-fA-F]{6}$/;
/* the faces, hats and glasses there are (game/avatar.js, read once: a look's are checked against them) */
let avIds = null;
function avIdsOf() {
  if (avIds) return avIds;
  avIds = { face: new Set(), hat: new Set(), glasses: new Set() };
  try {
    const src = fs.readFileSync(path.join(ROOT, 'game', 'avatar.js'), 'utf8');
    for (const [k, name] of [['face', 'AV_FACES'], ['hat', 'AV_HATS'], ['glasses', 'AV_GLASSES']]) {
      const i = src.indexOf('const ' + name + ' = ['), j = src.indexOf('\nconst ', i + 10);
      if (i >= 0) for (const x of src.slice(i, j).matchAll(/\n {2}\['([a-z0-9]{1,16})', '/g)) avIds[k].add(x[1]);
    }
  } catch (e) { log('avatar.js not read: ' + e.message); }
  return avIds;
}
/** a look (a player's colours, and what they wear: avatar.js): only what there is */
function cleanColors(c) {
  c = c && typeof c === 'object' ? c : {};
  const ids = avIdsOf();
  return { skin: HEX.test(c.skin) ? c.skin : '#f5cd30', shirt: HEX.test(c.shirt) ? c.shirt : '#2f6fdb', pants: HEX.test(c.pants) ? c.pants : '#2b3445',
    face: ids.face.has(c.face) ? c.face : 'smile', hat: ids.hat.has(c.hat) ? c.hat : '', glasses: ids.glasses.has(c.glasses) ? c.glasses : '' };
}
const count = v => Math.max(0, Math.min(1e7, Math.floor(+v) || 0));
/** a name nobody else in the room has (two tabs with the same saved guest name: "Guest12 2") */
function uniqueName(room, want, self) {
  const taken = n => [...room.players.values()].some(o => o !== self && o.name.toLowerCase() === n.toLowerCase());
  let name = want;
  for (let k = 2; taken(name); k++) name = want.slice(0, 17) + ' ' + k;
  return name;
}
// (name: what they're shown as, a logged-in player's Display Name; u: their username, uid: their User ID; guests: null;
// r: 'owner' or 'admin' (roleOf), so an admin's player card knows who it can kick and ban;
// m: in a match (from its map vote on), so the player card offers Spectate, not Challenge)
const info = p => ({ id: p.id, name: p.name, colors: p.colors, wins: p.wins, kills: p.kills, w: p.w, ll: p.ll && p.ll.length ? p.ll : undefined, lv: p.lv, sk: p.sk, paint: p.paint, wraps: p.wraps, charms: p.charms, fins: p.fins,
  u: p.uname || null, uid: p.uid || null, r: p.role || null, dev: p.dev, m: p.match ? 1 : 0,
  mt: p.mt || 0, mp: p.mp && p.mp.length ? p.mp : undefined });
/** someone went into a match or came out of one: their server hears (the player card) */
function tellInMatch(p) { if (p.room) toRoom(p.room, { t: 'pm', id: p.id, m: p.match ? 1 : 0 }); }
const ID = /^\w{1,16}$/;
/** level, win streak, name colour, wraps, charms and finishers (weapon -> its look) as a game says them: only in their shapes */
function cleanBadges(p, m) {
  p.lv = Math.max(1, Math.min(9999, Math.floor(+m.lv) || 1));
  p.sk = Math.max(0, Math.min(999, Math.floor(+m.sk) || 0));
  p.paint = typeof m.paint === 'string' && ID.test(m.paint) ? m.paint : null;
  const looks = o => {
    const w = {};
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      for (const k of Object.keys(o).slice(0, 16)) if (ID.test(k) && typeof o[k] === 'string' && ID.test(o[k])) w[k] = o[k];
    }
    return w;
  };
  p.wraps = looks(m.wraps); p.charms = looks(m.charms); p.fins = looks(m.fins);
  p.dq = m.dq === 0 || m.dq === 1 ? m.dq : 2;          // (who may challenge them: Settings, Challenge Requests)
  // (the small profile's: matches played, the four weapons they've held the longest: game/profile.js)
  p.mt = Math.max(0, Math.min(1e7, Math.floor(+m.mt) || 0));
  p.mp = Array.isArray(m.mp) ? m.mp.filter(x => typeof x === 'string' && weaponId(x)).slice(0, 4) : [];
}
function toRoom(room, msg, except) {
  const s = JSON.stringify(msg);
  for (const o of room.players.values()) if (o !== except) o.conn.send(s);
}

function enter(p, room) {
  p.room = room;
  p.name = uniqueName(room, p.want, p);
  room.players.set(p.id, p);
  p.conn.send({ t: 'welcome', id: p.id, name: p.name, room: room.id, max: MAX_PLAYERS, v: VERSION, players: [...room.players.values()].map(info),
    ps: room.ps ? { owner: room.psOwner, name: room.psName, mine: room.ps === p.acct } : null, ffa: room.ffa ? 1 : 0, mm: modeMaps, cm: cmapList });
  p.conn.send(padsMsg(room));
  if (p.party) partyTell(p.party);              // (moved server: their party, again, for the new lobby)
  toRoom(room, { t: 'join', p: info(p) }, p);
  tellFriends(p.acct);
  log(`${p.name} joined ${room.ffa ? 'FFA ' : ''}server ${room.id} (${room.players.size}/${MAX_PLAYERS})`);
  if (room.ffa) ffaArrive(p);
}
function leave(p) {
  const room = p.room;
  if (!room) return;
  unqueue(p);
  leaveMatch(p);
  unspec(p);
  duelDrop(p, 'gone');
  const padded = unpad(p);
  room.players.delete(p.id);
  p.room = null;
  toRoom(room, { t: 'leave', id: p.id });
  if (padded) checkPads(room);
  log(`${p.name} left server ${room.id} (${room.players.size}/${MAX_PLAYERS})`);
  tellFriends(p.acct);
  if (!room.players.size) { rooms.delete(room.id); if (room.ps && psRooms.get(room.ps) === room) psRooms.delete(room.ps); }
  else if (room.ffa) ffaTell(room);                  // (the FFA server's lobby shows how many are in it)
}

// ------------------------------------------------------------------ queue pads
/* Standing on a pad, a game says so ('pad'); everyone in the server sees the same pads. When
   every pad of a station is full it starts 3 s later (someone stepping off stops it).
   Unfair teams (their ask, 2026-12-09, as Rivals): one side full and the other short but not empty,
   the short side's players can all say READY ('pready'): then it starts the same way, uneven.
   Anyone stepping on or off takes the READYs back (they were for those players). */
// (no FFA: it's a server of its own now, never a pad or the PLAY queue. See "FFA servers")
// as QUEUE_STATIONS in game/maps.js: 4v4, 5v5 and the three-sided 1v1v1, 2v2v2 since 2026-12-16 (their ask)
const STATIONS = { '1v1': [1, 1], '2v2': [2, 2], '3v3': [3, 3], '4v4': [4, 4], '5v5': [5, 5], '1v1v1': [1, 1, 1], '2v2v2': [2, 2, 2] };
const SIDES = ['blue', 'red', 'green'];          // a station's pads in order (game/core.js TEAM_SIDES)
const START_MS = 3000;
const isStation = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(STATIONS, k);
function queueOf(room) {
  if (!room.queue) { room.queue = {}; for (const k in STATIONS) room.queue[k] = { pads: STATIONS[k].map(() => []), startAt: 0, ready: new Set(), sig: '' }; }
  return room.queue;
}
/** every station's pads (player ids per pad), seconds until it starts (0: not starting), and unfair
    teams: u, the short side's pad (-1: none), r, who on it said READY */
function padsMsg(room) {
  const q = queueOf(room), now = Date.now(), out = {};
  for (const k in q) out[k] = { p: q[k].pads, s: q[k].startAt ? Math.max(0.01, (q[k].startAt - now) / 1000) : 0, u: unfairSide(k, q[k]), r: [...q[k].ready] };
  return { t: 'pads', q: out };
}
/** a two-sided station with one side full and the other short but not empty: the short side's pad
    (its players can start it anyway, all READY), else -1 */
function unfairSide(k, st) {
  const cap = STATIONS[k], [a, b] = st.pads;
  if (cap.length !== 2) return -1;
  if (a.length >= cap[0] && b.length > 0 && b.length < cap[1]) return 1;
  if (b.length >= cap[1] && a.length > 0 && a.length < cap[0]) return 0;
  return -1;
}
/** off every pad; true if they were on one */
function unpad(p) {
  if (!p.room || !p.room.queue) return false;
  let was = false;
  for (const k in p.room.queue) for (const pad of p.room.queue[k].pads) {
    const i = pad.indexOf(p.id);
    if (i >= 0) { pad.splice(i, 1); was = true; }
  }
  return was;
}
/** pads changed: start or stop stations, tell the room */
function checkPads(room) {
  const q = queueOf(room);
  for (const k in q) {
    const st = q[k], sig = JSON.stringify(st.pads);
    if (sig !== st.sig) { st.sig = sig; st.ready.clear(); }       // someone stepped on or off: READYs go
    const full = st.pads.every((pad, i) => pad.length >= STATIONS[k][i]);
    const u = unfairSide(k, st), go = full || (u >= 0 && st.pads[u].every(id => st.ready.has(id)));
    if (go && !st.startAt) st.startAt = Date.now() + START_MS;
    else if (!go) st.startAt = 0;
  }
  toRoom(room, padsMsg(room));
}

// ------------------------------------------------------------------ matches
/* The phases and their lengths are game/match.js's. Each game works out its own player's hits
   and sends them ('hit'); this keeps everyone's health, the clock, the rounds and the score, and
   passes on what the others need to see (shots, swings, grenades: 'fx'). */
// (pick: the games' 2 s map reveal after the vote (match.js VOTE_REVEAL_MS) + their 15 s weapon pick. voteAll: what's
// left of the vote once everyone's voted, and first: the first round's countdown, after the pick (their call,
// 2026-12-14: "map pick should wait like 2 seconds count down after every choose map", the first round 2 s "instead
// 3 seconds", the rest 3 s; match.js VOTE_ALL_S, FIRST_COUNT_S))
const PHASE_MS = { vote: 10000, voteAll: 2000, pick: 17200, first: 2000, countdown: 3000, fight: 100000, roundEnd: 4000, lastRound: 3200, results: 14000 };
const ROUNDS_TO_WIN = 5, MAX_HP = 150;
// the FFA's full health (their ask, 2026-12-15: "in FFA every player's max health is set to 100"; game/core.js FFA_HP)
const FFA_HP = 100;
const fullHp = mt => (mt && mt.ffa ? FFA_HP : MAX_HP);
/* FFA is Rivals' (their ask, 2026-12-09): no rounds, one fight on a fixed timer; an elimination is worth 2 points, an
   assist (they hurt them this life) 1, and the most points when the time is up wins (then more eliminations, then
   fewer deaths). Whoever goes down is back up when they press Respawn ('respawn'), or FFA_RESPAWN_MS later anyway
   ('mspawn': their game picks where), behind a shield for FFA_SHIELD_MS that nothing hurts (their game ends it
   early once they move: 'unshield'; never past FFA_SHIELD_MAX_MS: picking weapons holds it). Each one down drops a
   Heal pack and an Ammo pack where they fell, for whoever gets there first (DROP_MS). As game/core.js FFA_TIME,
   FFA_RESPAWN, FFA_SHIELD, FFA_KILL, FFA_ASSIST, DROP_LIFE, DROP_HEAL (their calls, 2026-12-14) */
const FFA_MS = 480000, FFA_KILL = 2, FFA_ASSIST = 1;     // (8 minutes: their call, 2026-12-14, back from 5)
const FFA_RESPAWN_MS = 25000, FFA_MIN_DEAD_MS = 1000, FFA_SHIELD_MS = 3000, FFA_SHIELD_MAX_MS = 20000;
const FFA_WAIT_MS = 10000, FFA_RESULTS_MS = 14000;      // (between two matches; the end: the top five in a row, as long as a match's end screen)
const DROP_MS = 30000, DROP_HEAL = 0.33;
const LATE_HIT_MS = 3000;            // a hit from someone already dead still counts this long (their grenade, a trade)
const OHKO_DMG = 999;                // an admin's OHKO hit (their call, 2026-12-14: 999, not a full health bar's 150)
let nextMatch = 1;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const members = mt => [...mt.players.values()].filter(m => !m.gone);
/** everyone in the match, and whoever in its server is watching it (spectators) */
function toMatch(mt, msg, except) {
  const s = JSON.stringify(msg);
  for (const m of members(mt)) if (m.p !== except) m.p.conn.send(s);
  if (mt.specs) for (const o of mt.specs) if (o !== except) o.conn.send(s);
}
/** a full station: its players go to a match (first a map vote) */
function launch(room, k) {
  const q = room.queue[k], ffa = k === 'ffa', roster = [];
  q.pads.forEach((pad, ti) => pad.forEach(id => {
    const p = room.players.get(id);
    if (p && !p.match) roster.push({ p, team: ffa ? 'ffa' + roster.length : SIDES[ti] });
  }));
  q.pads = STATIONS[k].map(() => []); q.startAt = 0; q.ready.clear(); q.sig = '';
  toRoom(room, padsMsg(room));
  // (two sides at least: with unfair teams one side can be a single player, gone at the last moment)
  if (roster.length < 2 || (!ffa && new Set(roster.map(r => r.team)).size < 2)) return;
  startMatch(room, k, roster);
}
/** a match for these players ([{ p, team }], all in this room). Its ID (shown on the Tab board)
    is a short code, so a match can be told apart in a report */
function startMatch(room, k, roster) {
  const ffa = k === 'ffa', code = crypto.randomBytes(3).toString('hex').toUpperCase();
  // (off the PLAY queue; no longer watching another match; their challenges, both ways, are off)
  for (const r of roster) { unqueue(r.p, true); unspec(r.p); duelDrop(r.p, 'busy'); }
  // (FFA: the drops lying about, and the side the next one to join gets: 'ffa' + nextTeam)
  const mt = { id: nextMatch++, code, room, st: k, ffa, players: new Map(), scores: {}, round: 1, phase: 'vote', endsAt: Date.now() + PHASE_MS.vote, votes: new Map(), winner: null,
    specs: new Set(), win: null, rs: 0, drops: new Map(), dropN: 1, nextTeam: roster.length };
  for (const r of roster) {
    r.p.match = mt;
    const me = { p: r.p, team: r.team, hp: fullHp(mt), alive: true, diedAt: 0, ready: false, gone: false, l: null, k: 0, d: 0, as: 0, shield: 0 };
    mt.players.set(r.p.id, me); newBody(me, r.p);
    mt.scores[r.team] = 0;
  }
  (room.matches || (room.matches = new Set())).add(mt);
  for (const r of roster) { tellFriends(r.p.acct); tellInMatch(r.p); }
  mt.maps = modeMaps && modeMaps[k] ? modeMaps[k].slice() : null;     // (the maps its vote is on: as they are now)
  toMatch(mt, { t: 'mstart', id: mt.id, code, st: k, ms: PHASE_MS.vote, maps: mt.maps,
    roster: roster.map(r => ({ id: r.p.id, name: r.p.name, team: r.team, colors: r.p.colors, lv: r.p.lv, dev: r.p.dev })) });
  log(`match ${mt.id} [${code}] (${k}) in server ${room.id}: ${roster.map(r => r.p.name).join(', ')}`);
  return mt;
}

// ------------------------------------------------------------------ PLAY: the online queue
/* The lobby's PLAY button (their ask, 2026-12-08: not a walk to the pads): you're queued for a mode
   with everyone searching on this whole game server, whichever of its servers (rooms) they're in.
   Once there are enough for a match it starts; players from other rooms are moved to one room
   first (as Roblox moves you to a match's server): the one most of them are in that has space for
   the rest, else a new one. The pads stay for playing with the people in your own room.
   Private servers are in the same queue (their ask, 2026-12-10: "in the different server player can
   still queue online (include private server online queue)"; it was a queue of its own). A match of
   players who are all in one private server is played there, counting nothing as before; with anyone
   else it's a public match, so they're moved to a public server for it, and once it's over their
   game asks to go back ('psback'). */
// (a queue: the mode ('ffa') -> who is searching, longest first)
const MM = new Map();
const mmList = key => MM.get(key) || MM.set(key, []).get(key);
const mmKey = (p, k) => k;
const mmNeed = k => STATIONS[k].reduce((a, b) => a + b, 0);
/** everyone searching in that queue: how many are */
function mmTell(key) {
  const k = key.split(':').pop(), list = mmList(key);
  const s = JSON.stringify({ t: 'mm', st: k, n: list.length, need: mmNeed(k) });
  for (const o of list) o.conn.send(s);
  if (!list.length && key !== k) MM.delete(key);
}
/** off the queue (quiet: their game needn't be told, a match is starting) */
function unqueue(p, quiet) {
  const key = p.mm;
  if (!key) return false;
  const grp = p.mmGroup;
  p.mm = null; p.mmGroup = null;
  const list = mmList(key), i = list.indexOf(p);
  if (i >= 0) list.splice(i, 1);
  if (!quiet) p.conn.send({ t: 'mm', st: null });
  if (grp) for (const o of grp) if (o !== p && o.mm === key) unqueue(o, quiet);      // (a party searching together: all of it stops)
  mmTell(key);
  return true;
}
function mmJoin(p, k) {
  if (p.mm) unqueue(p, true);
  if (!isStation(k) || !p.room || p.match || p.w !== 0) { p.conn.send({ t: 'mm', st: null }); return; }
  // (a party: its leader's search is all of it in this server, together, on one side: mmForm)
  const grp = p.party ? [p].concat(p.party.members.filter(o => o !== p && o.room === p.room && !o.match)) : [p];
  const most = Math.max(...STATIONS[k]);
  if (grp.length > most) { p.conn.send({ t: 'mm', st: null }); p.conn.send({ t: 'sys', text: `Your party is too big for ${k}: ${most} at most on a side.` }); return; }
  const key = mmKey(p, k), list = mmList(key);
  for (const o of grp) {
    if (o !== p && o.mm) unqueue(o, true);
    if (unpad(o)) checkPads(o.room);
    o.mm = key; o.mmGroup = grp.length > 1 ? grp : null;
    list.push(o);
  }
  mmTell(key);
  const need = mmNeed(k);
  let sides;
  while ((sides = mmForm(k, list))) {
    const group = sides.flat();
    for (const o of group) { list.splice(list.indexOf(o), 1); o.mm = null; o.mmGroup = null; }
    let room = null;
    const from = new Set(group.map(o => o.room));
    if (from.size === 1 && group[0].room.ps) room = group[0].room;      // (all in one private server: played there)
    else {
      const n = new Map();
      for (const o of group) n.set(o.room, (n.get(o.room) || 0) + 1);
      for (const [r, c] of [...n].sort((a, b) => b[1] - a[1])) if (!r.ps && !r.ffa && r.players.size + need - c <= MAX_PLAYERS) { room = r; break; }
      if (!room) room = newRoom();
      for (const o of group) if (o.room !== room) {
        const was = o.room.ps ? o.room : null;
        leave(o); enter(o, room);
        o.psBack = was;                          // (their private server, to go back to after it)
        if (was) o.conn.send({ t: 'psback' });
      }
    }
    startMatch(room, k, sides.flatMap((l, s) => l.map(o => ({ p: o, team: SIDES[s] }))));
  }
  mmTell(key);
}
function setPhase(mt, phase, ms, extra) {
  mt.phase = phase; mt.endsAt = Date.now() + ms;
  toMatch(mt, Object.assign({ t: 'mphase', p: phase, ms, r: mt.round, sc: mt.scores, mw: mt.winner }, extra));
  if (mt.room.ffa && mt.room.ffa.mt === mt) ffaTell(mt.room);       // (the FFA server's lobby shows where its match is)
}
/** everyone back up; where each one starts: their place in their team (FFA: shuffled every round). ms: its countdown
    (the first round's after the pick: PHASE_MS.first) */
function startRound(mt, ms) {
  const list = members(mt), sp = {}, per = {};
  (mt.ffa ? shuffle(list.slice()) : list).forEach((m, i) => { sp[m.p.id] = mt.ffa ? i : (per[m.team] = (per[m.team] || 0) + 1) - 1; });
  for (const m of list) { m.hp = fullHp(mt); m.alive = true; m.diedAt = 0; m.hitBy = new Set(); newBody(m, m.p); }
  setPhase(mt, 'countdown', ms || PHASE_MS.countdown, { sp, off: mt.ffa ? Math.floor(Math.random() * 64) : 0 });
}
/** FFA's time is up (or only one is left): the most points wins */
function ffaOver(mt, ff) {
  if (mt.phase !== 'fight' && mt.phase !== 'countdown') return;
  const left = members(mt).sort((a, b) => (mt.scores[b.team] | 0) - (mt.scores[a.team] | 0) || (b.k | 0) - (a.k | 0) || (a.d | 0) - (b.d | 0));
  mt.winner = left.length ? left[0].team : null;
  if (ff) setPhase(mt, 'results', FFA_RESULTS_MS, { ff: 1, fs: ffaStats(mt) });
  else setPhase(mt, 'roundEnd', PHASE_MS.lastRound, { win: mt.winner });
}
/** FFA's end screen: everyone still in it, [id, eliminations, deaths, assists, points] (a late joiner's game
    never saw the start of it) */
const ffaStats = mt => members(mt).map(m => [m.p.id, m.k | 0, m.d | 0, m.as | 0, mt.scores[m.team] | 0]);
/** one team left standing (or the clock ran out: more alive, then more health, wins) */
function roundOver(mt, timeout) {
  if (mt.phase !== 'fight') return;
  const alive = [...new Set(members(mt).filter(m => m.alive).map(m => m.team))];
  // (level: the time up with the teams even (as many up, as much health between them), or the last of every
  // team down together: a team picked at random takes it (their call, 2026-12-14). No round is a draw)
  const anyOf = l => l[Math.floor(Math.random() * l.length)] || null;
  let win = null;
  if (alive.length === 1) win = alive[0];
  else if (!alive.length) win = anyOf([...new Set(members(mt).map(m => m.team))]);
  else if (timeout) {
    const score = t => members(mt).filter(m => m.team === t && m.alive).reduce((s, m) => s + 1000 + m.hp, 0);
    const top = Math.max(...alive.map(score));
    win = anyOf(alive.filter(t => score(t) === top));
  } else return;
  if (win) mt.scores[win]++;
  const over = !!win && mt.scores[win] >= ROUNDS_TO_WIN;
  if (over) mt.winner = win;
  setPhase(mt, 'roundEnd', over ? PHASE_MS.lastRound : PHASE_MS.roundEnd, { win });
}
function endMatch(mt, why) {
  toMatch(mt, { t: 'mend', why: why || '' });
  for (const m of mt.players.values()) if (m.p.match === mt) { m.p.match = null; tellFriends(m.p.acct); tellInMatch(m.p); }
  for (const o of mt.specs) if (o.spec === mt) o.spec = null;          // (the 'mend' above sent them back to the lobby)
  mt.specs.clear();
  if (mt.room.matches) mt.room.matches.delete(mt);
  log(`match ${mt.id} over${why ? ' (' + why + ')' : ''}`);
  // (an FFA server: its next match FFA_WAIT_MS from now, everyone in it back in its lobby till then)
  const f = mt.room.ffa;
  if (f && f.mt === mt) { f.mt = null; f.at = Date.now() + FFA_WAIT_MS; ffaTell(mt.room); }
}
function stepMatch(mt, now) {
  if (mt.ffa) {
    if (mt.phase === 'fight') for (const m of members(mt)) {
      // (FFA: back up FFA_RESPAWN_MS after going down, if they haven't pressed Respawn; the shield goes at the latest by its cap)
      if (!m.alive && m.diedAt && now - m.diedAt >= FFA_RESPAWN_MS) ffaUp(mt, m, now);
      else if (m.shield && now >= m.shield) ffaUnshield(mt, m);
    }
    for (const [id, d] of mt.drops) if (now >= d.until) mt.drops.delete(id);      // (their games let them go by themselves)
    // who's watching whom (the eye on the screen's corner): those out of it and the spectators, once a second or on a change
    if (mt.eyeDirty || now - (mt.eyeAt || 0) >= 1000) {
      mt.eyeDirty = false; mt.eyeAt = now;
      const e = eyesOf(mt), s = JSON.stringify(e);
      if (s !== mt.eyeSig) { mt.eyeSig = s; mt.eyes = e; toMatch(mt, { t: 'meyes', e }); }
    }
  }
  if (now < mt.endsAt) return;
  switch (mt.phase) {
    case 'vote': {
      // the most votes wins (a tie: one of them); nobody voted: Random. The games turn the winner
      // into a map (0 = Random: the one `rs` picks), so this needn't know the maps
      const n = new Map();
      for (const i of mt.votes.values()) n.set(i, (n.get(i) || 0) + 1);
      const top = Math.max(0, ...n.values()), best = top ? [...n.keys()].filter(i => n.get(i) === top) : [0];
      // (kept: someone who starts watching it later is told which map it is)
      mt.win = best[Math.floor(Math.random() * best.length)]; mt.rs = Math.floor(Math.random() * 1e9);
      toMatch(mt, { t: 'mvote', v: [...mt.votes], win: mt.win, rs: mt.rs, ms: PHASE_MS.pick });
      mt.phase = 'pick'; mt.endsAt = now + PHASE_MS.pick;
      if (mt.room.ffa && mt.room.ffa.mt === mt) ffaTell(mt.room);
      break;
    }
    case 'pick': startRound(mt, PHASE_MS.first); break;
    case 'countdown': setPhase(mt, 'fight', mt.ffa ? FFA_MS : PHASE_MS.fight); break;
    case 'fight': if (mt.ffa) ffaOver(mt); else roundOver(mt, true); break;
    case 'roundEnd':
      if (mt.winner) setPhase(mt, 'results', mt.ffa ? FFA_RESULTS_MS : PHASE_MS.results, mt.ffa ? { fs: ffaStats(mt) } : undefined);
      else { mt.round++; startRound(mt); }
      break;
    case 'results': endMatch(mt); break;
  }
}
function killed(mt, v, k, w, h, g) {
  v.alive = false; v.hp = 0; v.diedAt = Date.now(); v.d = (v.d | 0) + 1;
  let sc, dr;
  if (mt.ffa) {                     // (the points: for the elimination, and an assist for each other one who hurt them)
    if (k && k !== v) { mt.scores[k.team] = (mt.scores[k.team] | 0) + FFA_KILL; k.k = (k.k | 0) + 1; }
    for (const m of v.hitBy || []) if (m !== k && m !== v && !m.gone) { mt.scores[m.team] = (mt.scores[m.team] | 0) + FFA_ASSIST; m.as = (m.as | 0) + 1; }
    sc = mt.scores;
    dr = ffaDrops(mt, v);           // (a Heal pack and an Ammo pack where they fell)
    v.shield = 0;
    mt.eyeDirty = true;
  }
  v.hitBy = new Set();
  toMatch(mt, { t: 'mkill', v: v.p.id, k: k ? k.p.id : 0, w, h, g, sc, dr });
  if (!mt.ffa) roundOver(mt, false);
}
/** out of the match (left it, went back to the lobby, or left the server) */
function leaveMatch(p) {
  const mt = p.match;
  if (!mt) return;
  p.match = null;
  tellFriends(p.acct);
  tellInMatch(p);
  const me = mt.players.get(p.id);
  if (!me || me.gone) return;
  const wasAlive = me.alive;
  me.gone = true; me.alive = false;
  toMatch(mt, { t: 'mgone', id: p.id });
  const left = members(mt);
  if (!left.length) { endMatch(mt); return; }
  if (mt.phase === 'results') return;
  if (new Set(left.map(m => m.team)).size < 2) {
    // nobody left to play against: before the fighting it's off, after it the rest win
    if (mt.phase === 'vote' || mt.phase === 'pick') endMatch(mt, 'Not enough players left: the match was called off.');
    else if (mt.ffa && (mt.phase === 'fight' || mt.phase === 'countdown')) ffaOver(mt, true);
    else if (!mt.ffa && (mt.phase !== 'roundEnd' || !mt.winner)) { mt.winner = left[0].team; setPhase(mt, 'results', PHASE_MS.results, { ff: 1 }); }
    return;
  }
  if (wasAlive && !mt.ffa) roundOver(mt, false);
}

// ------------------------------------------------------------------ FFA servers
/* (their ask, 2026-12-14: "FFA is actually like a server instead of a match so it can't appear in the lobby"). The PLAY
   menu's Free For All ('ffa') moves you to a server of its own (room.ffa): the fullest one with space, else a new one.
   It plays one FFA match after another with everyone in it: FFA_WAIT_MS after the last one ended (or after a second
   player came in) the next one starts for all of them with its map vote, then the weapon pick (over as soon as
   everyone has picked), FFA_MS of fighting, and its end screen (FFA_RESULTS_MS). Coming in while one is on, you
   watch it ('fwatch': you're in its specs) until you Join ('ffajoin': a new side, 'madd' to everyone) or Quit to the
   server's lobby ('unspec'). The lobby's Watch / Join ('ffawatch') go back in; Leave ('pub') goes back to a public
   server. Leaving the match (the end screen's Leave, Stay or Leave's Leave) is the lobby too. ffaAuto: they came in
   and haven't gone to its lobby, so a match whose vote they missed is put in front of them once its map is known. */
function ffaState(room) {
  const f = room.ffa, mt = f.mt, now = Date.now();
  return { t: 'ffa', ph: mt ? mt.phase : f.at ? 'wait' : 'idle', ms: Math.max(0, (mt ? mt.endsAt : f.at || now) - now), n: room.players.size, need: 2 };
}
function ffaTell(room) { if (room.ffa) toRoom(room, ffaState(room)); }
/** someone came into an FFA server: what it's doing, and its match if one's on (watching it) */
function ffaArrive(p) {
  p.ffaAuto = true;
  ffaTell(p.room);
  ffaWatch(p, 0, false);
}
const FFA_LIVE = ['pick', 'countdown', 'fight'];
/** p watches the FFA server's match, first through the eyes of player `first` (0: anyone); join: and joins it at once
    (the lobby's Join). Everything about it now: its map, phase, clock, scores, who's in it (up or not, their
    health, weapons, shield, eliminations, deaths, assists), the drops lying about, who's watching whom. False: no
    match they can watch */
function ffaWatch(p, first, join) {
  const room = p.room, mt = room && room.ffa && room.ffa.mt, now = Date.now();
  if (!mt || p.match || mt.win === null || !FFA_LIVE.includes(mt.phase)) return false;
  unspec(p);
  p.spec = mt; mt.specs.add(p); mt.eyeDirty = true;
  p.ffaAuto = true;
  if (unpad(p)) checkPads(room);
  unqueue(p);
  p.conn.send({ t: 'fwatch', id: first | 0, mid: mt.id, code: mt.code, win: mt.win, rs: mt.rs, maps: mt.maps, p: mt.phase, r: mt.round, sc: mt.scores, ms: Math.max(0, mt.endsAt - now), join: join ? 1 : 0,
    roster: members(mt).map(m => ({ id: m.p.id, name: m.p.name, team: m.team, colors: m.p.colors, lv: m.p.lv, dev: m.p.dev, hp: m.hp, a: m.alive ? 1 : 0, l: m.l,
      k: m.k | 0, d: m.d | 0, as: m.as | 0, sh: m.shield > now ? 1 : 0 })),
    dr: [...mt.drops.values()].map(d => [d.id, d.k, d.x, d.y, d.z, Math.max(0, d.until - now)]), e: mt.eyes || {} });
  return true;
}
/** p (watching it, or in the lobby) joins the FFA server's match: a side of their own (theirs again if they were
    in it before: their points kept), out of it till they've picked their weapons and pressed Respawn
    (FFA_RESPAWN_MS at the latest). Before its fight starts they're in it as everyone is */
function ffaJoin(p) {
  const room = p.room, mt = room && room.ffa && room.ffa.mt, now = Date.now();
  if (!mt || p.match || !FFA_LIVE.includes(mt.phase)) return;
  unspec(p);
  p.ffaAuto = true;
  // (in at once, their own body, empty-handed while they pick their weapons (their ask, 2026-12-15: "while player is
  // choosing the weapon they should already spawn in with player's character and empty"), behind the shield from the
  // fight's start on (held while they pick, FFA_SHIELD_MAX_MS at the most; their game says when it's down: 'unshield')
  const pre = mt.phase === 'pick', sh = pre ? 0 : now + FFA_SHIELD_MAX_MS;
  let me = mt.players.get(p.id);
  if (me) Object.assign(me, { gone: false, alive: true, hp: FFA_HP, diedAt: 0, ready: false, shield: sh, hitBy: new Set() });
  else {
    me = { p, team: 'ffa' + mt.nextTeam++, hp: FFA_HP, alive: true, diedAt: 0, ready: false, gone: false, l: null, k: 0, d: 0, as: 0, shield: sh };
    mt.players.set(p.id, me);
    mt.scores[me.team] = 0;
  }
  p.match = mt;
  newBody(me, p);
  tellFriends(p.acct); tellInMatch(p);
  mt.eyeDirty = true;
  toMatch(mt, { t: 'madd', r: { id: p.id, name: p.name, team: me.team, colors: p.colors, lv: p.lv, dev: p.dev, k: me.k | 0, d: me.d | 0, as: me.as | 0, a: 1, sh: sh ? 1 : 0 }, sc: mt.scores, p: mt.phase });
  log(`${p.name} joined FFA match ${mt.id}`);
}
/** back up (FFA), behind the shield. f: even if they're up (a script's LoadCharacter) */
function ffaUp(mt, m, now, f) {
  m.alive = true; m.hp = FFA_HP; m.diedAt = 0; m.hitBy = new Set(); m.shield = now + FFA_SHIELD_MAX_MS;
  newBody(m, m.p);
  mt.eyeDirty = true;
  toMatch(mt, { t: 'mspawn', id: m.p.id, sh: FFA_SHIELD_MS, f });
}
function ffaUnshield(mt, m) { m.shield = 0; toMatch(mt, { t: 'mshield', id: m.p.id, on: 0 }); }
/** v went down (FFA): a Heal pack and an Ammo pack side by side where their game last put them ([id, kind, x, y, z, ms
    it lasts]; their games set it on the floor under that) */
function ffaDrops(mt, v) {
  const d = v.p.d;
  if (!Array.isArray(d)) return undefined;
  const now = Date.now(), out = [], r = x => Math.round(x * 100) / 100;
  for (const [k, dx] of [['heal', -0.7], ['ammo', 0.7]]) {
    const dr = { id: mt.dropN++, k, x: r(d[0] + dx), y: r(d[1]), z: r(d[2]), until: now + DROP_MS };
    mt.drops.set(dr.id, dr);
    out.push([dr.id, k, dr.x, dr.y, dr.z, DROP_MS]);
  }
  return out;
}
/** how many watch each player: { id: n }, from who the spectators and those out of it look through ('eye') */
function eyesOf(mt) {
  const e = {}, add = o => { if (o.eye) e[o.eye] = (e[o.eye] | 0) + 1; };
  for (const o of mt.specs) add(o);
  for (const m of members(mt)) if (!m.alive) add(m.p);
  return e;
}
/** every 100 ms: an FFA server's next match, once there are two to play it */
function ffaRoomStep(room, now) {
  const f = room.ffa;
  if (f.mt && !(room.matches && room.matches.has(f.mt))) { f.mt = null; f.at = now + FFA_WAIT_MS; ffaTell(room); }
  if (f.mt) {
    if (f.mt.win !== null && FFA_LIVE.includes(f.mt.phase))
      for (const o of room.players.values()) if (o.ffaAuto && !o.match && !o.spec && !o.mm && !o.moving && o.w === 0) ffaWatch(o, 0, false);
    return;
  }
  const pool = [...room.players.values()].filter(o => !o.match && !o.mm && !o.moving && !o.kicked);
  if (pool.length < 2) { if (f.at) { f.at = 0; ffaTell(room); } return; }
  if (!f.at) { f.at = now + FFA_WAIT_MS; ffaTell(room); return; }
  if (now < f.at) return;
  f.at = 0;
  f.mt = startMatch(room, 'ffa', shuffle(pool).map((o, i) => ({ p: o, team: 'ffa' + i })));
  ffaTell(room);
}
/** the PLAY menu's Free For All: into an FFA server */
function ffaGo(p) {
  if (!p.room || p.match || p.moving || p.kicked) return;
  if (p.room.ffa) { sys(p, 'You\'re in a Free For All server already.'); ffaArrive(p); return; }
  unqueue(p);
  let best = null;
  for (const r of rooms.values()) if (r.ffa && r.players.size < MAX_PLAYERS && (!best || r.players.size > best.players.size)) best = r;
  leave(p);
  enter(p, best || newRoom(null, null, null, true));
}

const fxNum = v => (typeof v === 'number' && Math.abs(v) < 1e5 ? Math.round(v * 100) / 100 : 0);
const fxVec = v => (Array.isArray(v) && v.length === 3 ? v.map(fxNum) : [0, 0, 0]);
const weaponId = w => (typeof w === 'string' && /^\w{1,16}$/.test(w) ? w : '');
// ------------------------------------------------------------------ the lobby's own fights
/* (their calls, 2026-12-14: "in the lobby weapons should be able to damage other player", explosions throwing people
   there too, an admin's Explosive Hands "should be blowing anyone"). Only the Owner and admins have weapons in the
   lobby (admin.js Equip Weapon): what they do there goes to everyone else in it ('fx'), the weapons in their hands
   too ('load' -> 'lload', ll: kept for whoever comes in later), and their hits come here ('hit' -> lobbyHit). The
   lobby keeps everyone's health of its own (lhp), full again on getting up after a death ('lup') or coming back to
   the lobby. Nothing in it counts for anything */
const inLobby = p => !!(p && p.room && !p.match && !p.spec && p.w === 0);
const isStaff = p => p.role === 'owner' || p.role === 'admin';
/* which maps each mode votes on (their ask, 2026-12-16; game/modemaps.js): the Owner's and admins' lists, kept in the
   store (cfg:modemaps). null, or a mode not in it: the games' own default for it. A match keeps the list it started with */
let modeMaps = null;
const MODE_KEYS = Object.keys(STATIONS).concat('ffa');
function cleanModeMaps(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {};
  for (const k of MODE_KEYS) {
    if (!Array.isArray(m[k])) continue;
    const l = [...new Set(m[k].filter(id => typeof id === 'string' && /^[a-z0-9_-]{1,24}$/.test(id)))].slice(0, 31);
    if (l.length) out[k] = l;
  }
  return Object.keys(out).length ? out : null;
}
function toLobby(room, msg, skip) { for (const q of room.players.values()) if (q !== skip && inLobby(q)) q.conn.send(msg); }
function lobbyHit(p, m) {
  const v = p.room && p.room.players.get(+m.v);
  if (!isStaff(p) || !inLobby(p) || !inLobby(v) || v === p || p.ldead || v.ldead || v.god) return;
  const hp = v.lhp == null ? MAX_HP : v.lhp;
  const n = p.ohko && +m.n > 0 ? Math.max(OHKO_DMG, hp) : Math.min(300, Math.max(0, +m.n || 0));      // (an admin's OHKO: 999)
  if (!(n > 0)) return;
  v.lhp = Math.max(0, Math.round((hp - n) * 100) / 100);
  const w = weaponId(m.w), h = m.h ? 1 : 0, g = m.g === 'backstab' || m.g === 'direct' ? m.g : null;
  toLobby(p.room, { t: 'ldmg', v: v.id, a: p.id, n, hp: v.lhp, h, w, g });
  if (v.lhp <= 0) { v.ldead = Date.now(); toLobby(p.room, { t: 'lkill', v: v.id, a: p.id, w, h, g }); }
}
function lobbyLoad(p, l) {
  if (!isStaff(p) || !Array.isArray(l) || l.length > 9 || !l.every(x => weaponId(x))) return;
  p.ll = l.slice();
  toRoom(p.room, { t: 'lload', id: p.id, l: p.ll }, p);
}

/** only the fields the games use, in their shapes */
function cleanFx(m) {
  if (!['shot', 'melee', 'nade', 'rl', 'proj', 'draw', 'boom'].includes(m.k)) return null;    // (boom: an admin's Explosive Hands)     // (proj: a rocket, an arrow, a dagger; draw: a Bow drawn / let down)
  return { k: m.k, w: weaponId(m.w), h: m.h ? 1 : 0, o: fxVec(m.o), v: fxVec(m.v), f: Math.min(10, Math.max(0, fxNum(m.f))),
    e: Array.isArray(m.e) ? m.e.slice(0, 4).map(fxVec) : [] };
}

// ------------------------------------------------------------------ a map's scripts
/* (their ask, 2026-12-22: "script use Lua the same as roblox studio": a game's Scripts run once, on its server, for everyone
   in it.) Each lobby and each match on a map with scripts (its def's tree) has a thread of its own for them
   (game/rbx_worker.js), begun when the first game in it says it has the map up ('rx' { up }), over with the match, or
   once the lobby's been empty for a minute. What the thread and the games tell each other goes through here as it is
   ('rx' { n: which world, l: [...] }). 30 times a second the thread hears how everybody is (rbRow); what a script wants of
   somebody (hp, mhp, spawn, kick) is done here, by the match's own rules, and everyone's told as of a hit or a kill.
   Whoever watches a match hears what changes in it, and has no say */
const RB_FILE = path.join(ROOT, 'game', 'rbx_worker.js');
const RB_MOST = 24, RB_MB = 160;                  // worlds at once (past that a map's scripts just don't run); memory one may take, MB
const RB_MSG = 32768, RB_RATE = 200000;           // bytes: the most one message of a player's may hold in one; all of theirs in a second
const RB_EMPTY_MS = 60000, RB_HUNG_MS = 30000, RB_ASK_MS = 6000, RB_BODY_MS = 1500;
const rbAll = new Set(), rbAsks = new Set();      // the worlds; who's asking to be let into one
let rbNext = 1, rbFullT = 0;
/** where p is, for a map's scripts: their match, the one they watch, or their server's lobby */
const rbAt = p => p.match || p.spec || (p.room && p.w === 0 ? p.room : null);
/** m (someone in a match; the player themselves, in a lobby) has a new body from now on. The scripts are told once their game has
    put it where it starts (rxl: how many bodies it's had, in each 's') */
function newBody(m, p) { m.body = (m.body | 0) + 1; m.bodyT = Date.now(); m.bodyL = p.rxl; m.mhp = 0; }
/** the map a match is on, as every game works it out from its vote (game/match.js voteMap, game/modemaps.js of). '': can't say */
function rbMap(mt) {
  const l = (mt.maps || MODE_DEFAULTS[mt.st] || []).filter(id => cmapList.some(e => e.id === id) || BUILT_MAPS.some(e => e.id === id));
  return !l.length ? '' : l[mt.win - 1] || l[(mt.rs >>> 0) % l.length];
}
/** which version of a map the games have now: the published one's first, then the maps folder's (game/mapstore.js) */
const rbRev = id => { const e = cmapList.find(x => x.id === id); return e ? e.rev : mapFiles[id] ? mapFiles[id].def.rev | 0 : -1; };
async function rbDef(id) {
  let d = null;
  if (cmapList.some(e => e.id === id)) { d = cmapCache.get(id) || await Store.get('cmap:l:' + id).catch(() => null); if (d) cmapCache.set(id, d); }
  else if (mapFiles[id]) d = mapFiles[id].def;
  return d && d.tree ? d : null;
}
const rbTell = (w, m) => { if (w.th) w.th.postMessage(m); else if (w.wait) w.wait.push(m); };
/** p's game has a map with scripts up (q: { id, rev, u: its own number for this }): into its world, begun by the first one there. Its
    first 's' from there may still be on its way: asked again for a few seconds (rbStep) */
function rbAsk(p, q) {
  const at = rbAt(p), mt = at && at !== p.room ? at : null, now = Date.now();
  const no = () => { rbAsks.delete(p); p.rbQ = null; p.conn.send({ t: 'rx', on: q.u, n: 0 }); };
  const map = !at || (mt && mt.win === null) ? null : mt ? rbMap(mt) : 'lobby';
  if (map === null || (map && map !== q.id) || (!mt && q.rev !== rbRev('lobby'))) { if (now - q.t > RB_ASK_MS) no(); return; }
  // (its scripts broke down here: not again in a match, in a lobby after a minute. Published again since: they may be mended)
  if (at.rbBad && at.rbBad.rev === q.rev && (mt || now - at.rbBad.t < 60000)) { no(); return; }
  let w = at.rb;
  if (w && !mt && w.rev !== q.rev) { rbEnd(w); w = null; }          // (the lobby's been published again)
  if (!w) w = rbBegin(at, mt, q.id, q.rev);
  if (!w) { no(); return; }
  rbAsks.delete(p); p.rbQ = null;
  rbDrop(p);
  const see = !!mt && !p.match, C = p.colors || {};
  w.who.set(p, { see, q: 0, was: {} });
  p.rb = w;
  p.conn.send({ t: 'rx', on: q.u, n: w.n });
  rbTell(w, { k: 'join', i: p.id, see, name: p.uname || p.name, dn: p.name, uid: p.uid || -p.id, team: mt && !mt.ffa && !see ? mt.players.get(p.id).team : '', staff: isStaff(p), col: { skin: C.skin, shirt: C.shirt, pants: C.pants } });
}
function rbDrop(p) {
  const w = p.rb;
  if (!w) return;
  p.rb = null;
  if (w.who.delete(p)) rbTell(w, { k: 'leave', i: p.id });
  if (!w.who.size) w.emptyT = Date.now();
}
function rbBegin(at, mt, id, rev) {
  const now = Date.now();
  if (rbAll.size >= RB_MOST) { if (now - rbFullT > 60000) { rbFullT = now; log(`scripts: ${rbAll.size} maps' are running, no more at once`); } return null; }
  const w = at.rb = { n: rbNext++, id, rev, at, mt, who: new Map(), th: null, wait: [], over: false, emptyT: now, heardT: now, ph: '' };
  rbAll.add(w);
  rbDef(id).then(def => {
    if (w.over) return;
    if (!def) { rbEnd(w, 'the map has none'); return; }
    const th = new Worker(RB_FILE, { workerData: { def, match: !!mt, sides: mt && !mt.ffa ? SIDES.slice(0, STATIONS[mt.st].length) : [] }, resourceLimits: { maxOldGenerationSizeMb: RB_MB } });
    th.on('message', m => { try { rbHear(w, m); } catch (e) { log('scripts: ' + e.message); } });
    th.on('error', e => { log(`scripts of ${id}: ${e.message}`); rbEnd(w, e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'they took too much memory' : 'something went wrong'); });
    th.on('exit', () => rbEnd(w, 'they ended'));
    w.th = th; w.heardT = Date.now();
    for (const m of w.wait) th.postMessage(m);
    w.wait = null;
  }).catch(e => { log(`scripts of ${id}: ${e.message}`); rbEnd(w, 'something went wrong'); });
  return w;
}
/** over. why: it wasn't meant to be: their games are told */
function rbEnd(w, why) {
  if (w.over) return;
  w.over = true; rbAll.delete(w);
  if (w.at.rb === w) w.at.rb = null;
  if (why) w.at.rbBad = { t: Date.now(), rev: w.rev };
  for (const p of w.who.keys()) { p.rb = null; if (why) p.conn.send({ t: 'rx', n: w.n, end: why }); }
  w.who.clear();
  if (w.th) { const th = w.th; th.postMessage({ k: 'stop' }); setTimeout(() => th.terminate(), 2000).unref(); }
}
/** what a script did, or wants done */
function rbHear(w, m) {
  if (w.over) return;
  w.heardT = Date.now();
  if (m.k === 'to') { const s = `{"t":"rx","n":${w.n},"l":${m.s}}`; for (const p of w.who.keys()) if (m.i.includes(p.id)) p.conn.send(s); return; }
  // (a line of Output's: the Owner and admins have it in their browser's console, as Roblox's owner in the Developer Console)
  if (m.k === 'out') { for (const p of w.who.keys()) if (isStaff(p)) p.conn.send({ t: 'rx', n: w.n, out: [m.kind, m.text, m.src] }); return; }
  const p = [...w.who.keys()].find(x => x.id === m.i), s = p && w.who.get(p), mt = w.mt, me = mt && p ? mt.players.get(p.id) : p, now = w.heardT;
  if (!s || s.see || !me) return;
  if (m.k === 'kick') { log(`${p.name} was kicked by a script of ${w.id}`); sendOut(p, kickMsg(cleanWhy(m.why))); return; }
  s.q = m.q;
  const full = me.mhp || fullHp(mt), up = mt ? me.alive && !me.gone : !p.ldead, hp = mt ? me.hp : p.lhp == null ? full : p.lhp;
  if (m.k === 'spawn') {
    if (!mt) { p.lhp = MAX_HP; p.ldead = 0; newBody(p, p); p.conn.send({ t: 'rx', n: w.n, l: [['do', 'spawn']] }); toLobby(p.room, { t: 'ldmg', v: p.id, a: p.id, n: 0, hp: MAX_HP, m: MAX_HP }, p); }
    else if (!me.gone && (mt.phase === 'fight' || mt.phase === 'countdown')) {
      if (mt.ffa) ffaUp(mt, me, now, 1);
      else { me.alive = true; me.hp = MAX_HP; me.diedAt = 0; me.hitBy = new Set(); newBody(me, p); toMatch(mt, { t: 'mspawn', id: p.id, f: 1 }); }
    }
    return;
  }
  // (of a body that's gone; down already; before or after the fight)
  if (m.b !== (me.body | 0) + 1 || !up || (mt && mt.phase !== 'fight')) return;
  if (m.k === 'mhp') me.mhp = Math.max(0.01, Math.min(1e6, m.v));
  // (what it changed, not what it is: a hit at the same moment counts too)
  const v = Math.round(100 * (m.k === 'mhp' ? Math.min(hp, me.mhp) : m.v <= 0 ? 0 : Math.max(0, Math.min(full, hp + m.v - m.was)))) / 100;
  if (v < hp && (p.god || (mt && me.shield > now))) return;
  const say = { t: mt ? 'mdmg' : 'ldmg', v: p.id, a: p.id, n: Math.round((hp - v) * 100) / 100, hp: v, m: me.mhp || undefined, h: 0, w: '', g: null };
  if (mt) { me.hp = v; toMatch(mt, say); if (v <= 0) killed(mt, me, null, '', 0, null); }
  else { p.lhp = v; toLobby(p.room, say); if (v <= 0) { p.ldead = now; toLobby(p.room, { t: 'lkill', v: p.id, a: p.id, w: '', h: 0, g: null }); } }
}
/** a player's 'rx': { up: a map's id, rev, u } its game has it up; { n, l: [...] } what their scripts send; { n, o: [...] } where the loose parts are;
    { n, say } a chat line that began with a / (it goes to no one else); { n, die: 1 } a LocalScript took their Health */
function rbMsg(p, m, size) {
  const now = Date.now(), w = p.rb, s = w && w.who.get(p);
  if (m.up !== undefined) { if (typeof m.up === 'string' && SD_ID.test(m.up)) { p.rbQ = { id: m.up, rev: m.rev | 0, u: m.u | 0, t: now }; rbAsks.add(p); rbAsk(p, p.rbQ); } return; }
  if (!s || s.see || m.n !== w.n) return;
  if (now - (p.rbT || 0) > 1000) { p.rbT = now; p.rbB = 0; }
  if ((p.rbB += size) > RB_RATE) return;
  if (Array.isArray(m.l)) rbTell(w, { k: 'm', i: p.id, l: m.l.slice(0, 256) });
  if (Array.isArray(m.o)) rbTell(w, { k: 'o', i: p.id, l: m.o.slice(0, 128) });
  if (typeof m.say === 'string' && now - (p.rbSay || 0) >= 400) { p.rbSay = now; rbTell(w, { k: 'chat', i: p.id, text: m.say.replace(/[\u0000-\u001f]/g, '').slice(0, 150) }); }
  if (m.die) rbHear(w, { k: 'hp', i: p.id, b: ((w.mt ? w.mt.players.get(p.id) || {} : p).body | 0) + 1, v: 0, was: 0, q: s.q });
}
/** how p is, for the scripts: what's changed of it since the last time (rbx_worker.js row); null: nothing, or they aren't there yet */
function rbRow(w, p, s, now) {
  const mt = w.mt, me = mt ? mt.players.get(p.id) : p;
  if (!me || !p.d || p.w !== (mt ? 2 : 0)) return null;
  const b = (me.body | 0) + 1;
  // (a new body: once it's where it starts. A hidden game says nothing: a moment later all the same)
  if (s.was.b !== b && p.rxl === me.bodyL && now - (me.bodyT || 0) < RB_BODY_MS) return null;
  const full = me.mhp || fullHp(mt), v = { b, a: (mt ? me.alive : !p.ldead) ? 1 : 0, h: mt ? me.hp : p.lhp == null ? full : p.lhp, m: full, g: p.god || (mt && me.shield > now) ? 1 : 0, q: s.q }, r = { i: p.id };
  let any = false;
  for (const k in v) if (v[k] !== s.was[k]) { s.was[k] = r[k] = v[k]; any = true; }
  if (p.dv !== s.dv) { s.dv = p.dv; r.d = p.d; r.n = p.rxn | 0; any = true; }
  return any ? r : null;
}
/** 30 times a second */
function rbStep(now) {
  for (const p of [...rbAsks]) if (p.conn.dead || !p.rbQ) rbAsks.delete(p); else rbAsk(p, p.rbQ);
  for (const w of [...rbAll]) {
    for (const [p, s] of [...w.who]) if (p.conn.dead || rbAt(p) !== w.at || s.see !== (!!w.mt && !p.match)) rbDrop(p);
    const gone = w.mt ? !(w.mt.room.matches && w.mt.room.matches.has(w.mt)) : rooms.get(w.at.id) !== w.at;
    if (gone || (!w.who.size && now - w.emptyT > RB_EMPTY_MS)) { rbEnd(w); continue; }
    if (w.th && now - w.heardT > RB_HUNG_MS) { log(`scripts of ${w.id}: no word from them for ${RB_HUNG_MS / 1000} s, stopped`); rbEnd(w, 'they hung'); continue; }
    const m = { k: 't', l: [] };
    if (w.mt && w.mt.phase !== w.ph) m.ph = w.ph = w.mt.phase;
    for (const [p, s] of w.who) { const r = s.see ? null : rbRow(w, p, s, now); if (r) m.l.push(r); }
    if (m.l.length || m.ph !== undefined) rbTell(w, m);
  }
}
/** a map's been published (or taken back): the lobbies on the one before it begin again, as their games ask */
function rbMapNew(id) { for (const w of [...rbAll]) if (!w.mt && w.id === id) rbEnd(w); }

// ------------------------------------------------------------------ watching a match from the lobby
/* The player card's Spectate (their ask, 2026-12-09, as Rivals'): someone in your server is in a
   match, and you watch it through their eyes from the lobby. The watcher's game is told the match
   as it is now ('spec'), then gets what its players get (toMatch) and everyone's place (the room's
   'snap'), until the match ends ('mend') or they stop ('unspec'). Nobody in the match can tell. */
function unspec(p) {
  const mt = p.spec;
  if (!mt) return;
  p.spec = null;
  mt.specs.delete(p);
}
function spec(p, id) {
  const t = p.room && p.room.players.get(id), mt = t && t.match;
  const refuse = why => p.conn.send({ t: 'specx', why });
  if (t === p || p.kicked) return;
  if (!t) return refuse('They left the server.');
  if (p.match) return refuse('You\'re in a match yourself.');
  if (!mt || mt.room !== p.room) return refuse(t.name + ' isn\'t in a match any more.');
  if (mt.win === null) return refuse(t.name + '\'s match is still voting for its map: try again in a few seconds.');
  if (mt.phase === 'results') return refuse(t.name + '\'s match is just ending.');
  if (p.room.ffa && p.room.ffa.mt === mt) { if (!ffaWatch(p, t.id, false)) refuse('That match can\'t be watched right now.'); return; }
  unspec(p);
  p.spec = mt; mt.specs.add(p);
  if (unpad(p)) checkPads(p.room);           // (off the pads and the PLAY queue while you watch)
  unqueue(p);
  p.conn.send({ t: 'spec', id: t.id, mid: mt.id, code: mt.code, st: mt.st, win: mt.win, rs: mt.rs, maps: mt.maps, p: mt.phase, r: mt.round, sc: mt.scores, mw: mt.winner,
    ms: Math.max(0, mt.endsAt - Date.now()),
    roster: [...mt.players.values()].filter(m => !m.gone).map(m => ({ id: m.p.id, name: m.p.name, team: m.team, colors: m.p.colors, hp: m.hp, a: m.alive ? 1 : 0, l: m.l })) });
}

// ------------------------------------------------------------------ parties
/* Parties (their ask and video, 2026-12-16, Rivals'): up to PARTY_MAX together. Its leader invites someone in their
   server ({id}), or a friend in another one ({u}: their username: saying yes brings them over, if there's room). An
   invite lasts PARTY_INV_MS. Everyone in it hears the party ('party': { lead, m }; lead 0: you're in none). Only the
   leader searches (PLAY: 'mm'), for the whole party at once: its members in the leader's server go into the queue
   together and play on one side (mmForm). A member leaves ('pleave'); the leader takes one out ('pkick') or hands
   it on ('plead'). A party of one is no party. Going offline leaves it; moving server (for a match) doesn't */
const PARTY_MAX = 5, PARTY_INV_MS = 30000;
let nextParty = 1;
/* A friend who isn't in the game (their ask, 2026-12-17: Roblox's invite box "was for the player that is not in the game and
   send invite in the web"): the invite waits for them on the website (Home, and a pop-up on any page: game/site.js), for
   WEB_INV_MS. Its JOIN opens the game in the leader's server, in the party (hello's pj: partyWebAccept). Opening the game
   by itself, it comes as the game's own invite (Accept / Decline: webInvDeliver). Kept here only: a restart drops them */
const WEB_INV_MS = 600000;
const webInv = new Map();          // their account -> Map(your account -> { n, dn, id, c, lv, pic, at, until })
setInterval(() => { const now = Date.now(); for (const [k, box] of webInv) { for (const [f, v] of box) if (now > v.until) box.delete(f); if (!box.size) webInv.delete(k); } }, 60000);
function findPlayer(id) { for (const r of rooms.values()) { const o = r.players.get(id); if (o) return o; } return null; }
const partyCard = o => ({ id: o.id, name: o.name, u: o.uname || null, dn: o.dn || null, dev: o.dev, lv: o.lv, colors: o.colors, r: o.room ? o.room.id : 0 });
function partyTell(pt) {
  const s = JSON.stringify({ t: 'party', id: pt.id, lead: pt.lead.id, m: pt.members.map(partyCard) });
  for (const o of pt.members) o.conn.send(s);
}
/** a party's search stops (it changed: its leader starts it again) */
function partyStop(pt) { for (const o of pt.members) if (o.mm) unqueue(o); }
function partyLeave(p, why) {
  const pt = p.party;
  if (!pt) return;
  p.party = null;
  pt.members = pt.members.filter(o => o !== p);
  p.conn.send({ t: 'party', lead: 0, why: why || 'left' });
  partyStop(pt);
  if (pt.members.length < 2) { for (const o of pt.members) { o.party = null; o.conn.send({ t: 'party', lead: 0, why: 'empty' }); } return; }
  if (pt.lead === p) pt.lead = pt.members[0];
  partyTell(pt);
}
async function partyInvite(p, m) {
  const now = Date.now();
  if (now - (p.pinvT || 0) < 500 || p.kicked || !p.room) return;
  p.pinvT = now;
  let t = null;
  // (u: a friend in the game, any server; w: a friend the game thinks isn't in it: in it after all, the same)
  const un = typeof m.u === 'string' && m.u ? m.u : typeof m.w === 'string' && m.w ? m.w : null;
  if (un) { const set = online.get(un.toLowerCase()); if (set) for (const o of set) if (o.room) { t = o; break; } }
  else t = findPlayer(+m.id);
  const tell = st => p.conn.send({ t: 'pinvs', id: t ? t.id : 0, u: un ? un.slice(0, 20) : null, st });
  if (!t && typeof m.w === 'string' && m.w) return partyWebInvite(p, m.w, tell);      // (not in the game: on the website)
  if (!t || t === p) return tell('gone');
  const pt = p.party;
  if (pt && pt.lead !== p) return tell('lead');
  if (pt && pt.members.includes(t)) return tell('in');
  if (pt && pt.members.length >= PARTY_MAX) return tell('full');
  const other = t.room !== p.room;
  if (other && !(t.acct && p.acct)) return tell('gone');            // (another server: friends only)
  if (t.acct && p.acct) {
    const ta = await getAccount(t.acct).catch(() => null);
    if (ta && soc(ta).b.includes(p.acct)) return tell('blocked');
    if (other && !(ta && inList(soc(ta).f, p.acct))) return tell('gone');
  }
  if (p.conn.dead || t.conn.dead || !t.room) return;
  (p.pinv || (p.pinv = new Map())).set(t.id, now + PARTY_INV_MS);
  t.conn.send({ t: 'pin', id: p.id, name: p.name, u: p.uname || null, dn: p.dn || null, colors: p.colors, lv: p.lv, dev: p.dev,
    n: pt ? pt.members.length : 1, other: other ? 1 : 0, ms: PARTY_INV_MS });
  tell('sent');
}
/** an invite for a friend who isn't in the game (name: their username): on the website for them */
async function partyWebInvite(p, name, tell) {
  const pt = p.party;
  if (pt && pt.lead !== p) return tell('lead');
  if (pt && pt.members.length >= PARTY_MAX) return tell('full');
  if (!p.acct) return tell('gone');
  const [ta, me] = await Promise.all([byName(name).catch(() => null), getAccount(p.acct).catch(() => null)]);
  if (!ta || !me || ta.key === p.acct) return tell('gone');
  const ts = soc(ta);
  if (ts.b.includes(p.acct)) return tell('blocked');
  if (!inList(ts.f, p.acct)) return tell('gone');                    // (friends only)
  if (p.conn.dead || !p.room) return;
  const now = Date.now();
  let box = webInv.get(ta.key);
  if (!box) webInv.set(ta.key, box = new Map());
  box.delete(p.acct);
  box.set(p.acct, Object.assign(cardOf(me), { at: now, until: now + WEB_INV_MS }));
  if (box.size > 20) box.delete(box.keys().next().value);
  tell('web');
  log(`${p.name} invited ${ta.name} to their party, on the website`);
}
/** a website invite from name to p, still good: the server it would take them to (the leader's), or null */
function webInvRoom(p, name) {
  const fk = typeof name === 'string' ? name.toLowerCase() : '', box = p.acct && webInv.get(p.acct), inv = box && box.get(fk);
  if (!inv || Date.now() > inv.until) return null;
  for (const o of online.get(fk) || []) if (o.room && !o.room.ffa && o.room.players.size < MAX_PLAYERS) return o.room;
  return null;
}
/** p came by the website's JOIN on name's invite: into their party (and their server, if not there yet) */
function partyWebAccept(p, name) {
  if (!p.acct || typeof name !== 'string' || !/^\w{1,20}$/.test(name)) return;
  const fk = name.toLowerCase(), box = webInv.get(p.acct), inv = box && box.get(fk);
  if (box) { box.delete(fk); if (!box.size) webInv.delete(p.acct); }
  if (!inv || Date.now() > inv.until) { p.conn.send({ t: 'pinx', id: 0, st: 'late' }); return; }
  let c = null;
  for (const o of online.get(fk) || []) if (o.room) { c = o; break; }
  if (!c || c === p) { p.conn.send({ t: 'pinx', id: 0, st: 'gone' }); return; }
  (c.pinv || (c.pinv = new Map())).set(p.id, Date.now() + PARTY_INV_MS);
  partyAnswer(p, c.id, true);
}
/** p's in the game now: website invites still waiting, from someone playing, come as the game's own (Accept / Decline) */
function webInvDeliver(p) {
  const box = p.acct && webInv.get(p.acct);
  if (!box) return;
  const now = Date.now();
  for (const [fk, inv] of [...box]) {
    if (now > inv.until) { box.delete(fk); continue; }
    let c = null;
    for (const o of online.get(fk) || []) if (o.room) { c = o; break; }
    if (!c || c === p || (c.party && c.party.members.includes(p))) continue;
    box.delete(fk);
    (c.pinv || (c.pinv = new Map())).set(p.id, now + PARTY_INV_MS);
    p.conn.send({ t: 'pin', id: c.id, name: c.name, u: c.uname || null, dn: c.dn || null, colors: c.colors, lv: c.lv, dev: c.dev,
      n: c.party ? c.party.members.length : 1, other: c.room !== p.room ? 1 : 0, ms: PARTY_INV_MS });
  }
  if (!box.size) webInv.delete(p.acct);
}
/** p answers c's invite (ok: yes) */
function partyAnswer(p, id, ok) {
  const c = findPlayer(id), now = Date.now(), until = c && c.pinv && c.pinv.get(p.id);
  if (!until) { p.conn.send({ t: 'pinx', id, st: 'gone' }); return; }
  c.pinv.delete(p.id);
  const tell = st => c.conn.send({ t: 'pinvs', id: p.id, u: p.uname || null, st });
  const no = st => { p.conn.send({ t: 'pinx', id, st }); tell(st); };
  if (now > until) return no('late');
  if (!ok) return tell('no');
  let pt = c.party;
  if (pt && pt.lead !== c) return no('gone');
  if (pt && pt.members.length >= PARTY_MAX) return no('full');
  if (p.match || !c.room) return no('busy');
  // (from another server: over to theirs, if it has room)
  if (p.room !== c.room) {
    if (c.room.players.size >= MAX_PLAYERS || c.room.ffa) return no('room');
    leave(p); enter(p, c.room);
  }
  if (p.party) partyLeave(p, 'moved');
  if (!pt) pt = c.party = { id: nextParty++, lead: c, members: [c] };
  pt.members.push(p); p.party = pt;
  partyStop(pt);
  partyTell(pt);
  log(`${p.name} joined ${c.name}'s party (${pt.members.length})`);
}
/** who of a queue makes a match of mode k, each party whole on one side: the sides' players, or null */
function mmForm(k, list) {
  const caps = STATIONS[k], need = mmNeed(k), units = [], seen = new Set();
  for (const o of list) {
    if (seen.has(o)) continue;
    const g = (o.mmGroup || [o]).filter(x => list.includes(x));
    for (const x of g) seen.add(x);
    units.push(g);
  }
  // (first fit, biggest first; sides tried in a random order when it's for real)
  const pack = (us, mix) => {
    const room = caps.slice(), out = caps.map(() => []), order = mix ? shuffle(caps.map((_, i) => i)) : caps.map((_, i) => i);
    for (const u of us.slice().sort((a, b) => b.length - a.length)) {
      const s = order.find(i => room[i] >= u.length);
      if (s === undefined) return null;
      room[s] -= u.length; out[s].push(...u);
    }
    return out;
  };
  const picked = [];
  let n = 0;
  for (const u of units) {
    if (n + u.length > need || !pack(picked.concat([u]))) continue;
    picked.push(u); n += u.length;
    if (n === need) return pack(shuffle(picked), true);
  }
  return null;
}
// ------------------------------------------------------------------ Map Studio
/* The Map Studio (their ask, 2026-12-16: "edit or make the map and the texture of the map like in Roblox Studio for me or
   admin ... and show like teamwork in Roblox Studio when someone join to make edit of the map"): the Owner and admins
   build arenas in the game (game/studio.js). A map being built is a draft, kept here (cmap:d:<id>) and saved a moment
   after each change. Everyone who has it open edits it together, as in Team Create: each change comes here, goes in, in
   the order changes come, and goes out to all of them, its maker too (that's how their game knows it went in, and in
   what order). Each also sees where the others' cameras are and what they have selected. Publish copies the draft to
   the map people play (cmap:l:<id>); every game is told (cmaps) and fetches it (cmap). A draft made from a built-in map
   keeps its id (arena, docks...): published, it takes that map's place; Unpublish puts the built-in one back.
   A part: [x, y, z, sizeX, sizeY, sizeZ, colour, material, collides, ramp (0 or the side it rises toward), name?,
   orientation?] (orientation: Roblox's, [x, y, z] degrees, at any angle: their answer, 2026-12-17; left out while it's
   0, 0, 0, the name '' before it when there's none); a start: { sp: 'a' (blue) | 'b' (red) | 'c' (green) | 'd' (yellow) | 'f' (FFA), x,
   y, z, yaw }. Each draft keeps its history (their ask, 2026-12-17: "leave a map update who did and who published the
   map history"): who made it, who changed it and how much, who published and unpublished it (sdLog) */
// (the materials: game/matlib.js's MAT_LIST, read from it so the two never differ; the old list if it can't be read)
const SD_KINDS = (() => {
  try { const k = [...fs.readFileSync(path.join(ROOT, 'game', 'matlib.js'), 'utf8').matchAll(/^  \{ k: '([A-Za-z]+)'/gm)].map(m => m[1]); if (k.length > 10) return new Set(k); } catch (e) { /* below */ }
  return new Set(['tile', 'stud', 'smooth', 'ceil', 'neon', 'ceilLight', 'glass', 'wood', 'brick', 'metal', 'concrete', 'grass', 'sand']);
})();
const SD_SHAPES = new Set(['ball', 'cyl', 'cw']);
const SD_FAR = 5000, SD_BIG = 1024;      // how far out a part can be (each way, from the middle), how big (Roblox's 2048 studs)
const SD_MAX = 10000, SD_BYTES = 900000, SD_SAVE_MS = 2500, SD_MSG = 1 << 20;
const SD_COLS = ['#ff5a52', '#3d8bff', '#41d67a', '#f2b134', '#c084fc', '#22d3ee', '#fb7185', '#a3e635'];
const SD_ID = /^[a-z0-9_-]{1,24}$/, SD_IID = /^[a-z0-9]{1,16}$/i, SD_HEX = /^#[0-9a-f]{6}$/i;
const SD_LOG = 150, SD_MERGE_MS = 30 * 60000;       // the history: entries kept; an editor's changes this close together are one entry
let cmapList = [];              // published maps: [{ id, name, rev, by, at, base }]
let sdIdx = [];                 // every draft: [{ id, name, base, by, at, n }]
const sdDrafts = new Map();     // drafts in use: id -> { d: { id, base, meta, items, rev, by, at, made, log, logN }, items: Map(iid -> part), members: Map(p -> { c, cam, sel }), saveT }
const cmapCache = new Map();    // published maps read lately: id -> def
const sdNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** an angle in degrees as a part keeps it: -180 up to 180, to a thousandth (game/studio.js sdDeg is the same) */
const sdDeg = n => { let a = ((n % 360) + 360) % 360; if (a > 180) a -= 360; a = Math.round(a * 1000) / 1000; return a === -180 ? 180 : a || 0; };
/* What a part holds (their ask, 2026-12-18: "add BillboardGui and SurfaceGui or like proximityprompt and any other like
   roblox studio"): SurfaceGuis, BillboardGuis (with their TextLabels and Frames), ProximityPrompts, PointLights, kept in
   its properties' k. Checked by game/instances.js's own schema, read from it (between its SCHEMA marks), so the two never
   differ: each property its type's (a number in its range, a colour, one of an enum's), its default when it's no good */
const SD_INST = (() => {
  // (their ask, 2026-12-21: every UI object Roblox Studio has, in each other: checked by game/instances.js's own code (between
  // its SHARED marks), the same code the game runs, so the two can never differ)
  try {
    const src = fs.readFileSync(path.join(ROOT, 'game', 'instances.js'), 'utf8');
    const m = /\/\*SCHEMA\*\/([\s\S]*?)\/\*END\*\//.exec(src), sh = /\/\*SHARED\*\/([\s\S]*?)\/\*SHAREDEND\*\//.exec(src);
    const api = new Function(sh[1] + '\nreturn { instExpand, instCleanWith, instTree, instLoose, instSum, instMerge, instMarks, instWelds, rigLook, INST_MAX };')();
    const S = api.instExpand(JSON.parse(m[1]));
    return { S, K: api.instCleanWith(S), max: api.INST_MAX, tree: api.instTree, loose: api.instLoose, sum: api.instSum, merge: api.instMerge, marks: api.instMarks, welds: api.instWelds, look: api.rigLook };
  } catch (e) { console.log('game/instances.js: its schema could not be read, so parts hold nothing:', e.message); return { S: {}, K: { list: () => [], svc: () => null, svcs: {}, set: () => null, rig: v => v }, max: 0, tree: () => null, loose: () => [], sum: String, merge: (o, a, b) => b, marks: (f, t) => t, welds: () => false, look: () => null }; }
})();
/** a part's objects (inside 'part'), or the StarterGui's ScreenGuis ('sgui'), each as it's kept: only what's not its default */
function sdKids(list, inside) { return SD_INST.K.list(list, inside || 'part', true); }
/** what it's in (a Model's or a Folder's id: game/studio.js sdParent), checked */
const sdPid = p => (typeof p === 'string' && SD_IID.test(p) ? p : null);
/** a part, a start, a rig, a service, a Model or a Folder as the game sent it, checked (null: no good) */
function sdItem(v) {
  // (a Model or a Folder (their ask, 2026-12-21): its name, what it's in, a Model's Scale. Publish leaves them out)
  if (v && typeof v === 'object' && !Array.isArray(v) && (v.g === 'm' || v.g === 'f')) {
    const o = { g: v.g, n: typeof v.n === 'string' && v.n.trim() ? v.n.trim().replace(/\s+/g, ' ').slice(0, 32) : v.g === 'm' ? 'Model' : 'Folder' };
    if (sdPid(v.p)) o.p = v.p;
    if (v.g === 'm' && sdNum(v.sc, 0.001, 1000) && v.sc !== 1) o.sc = Math.round(v.sc * 1000) / 1000;
    // (its PrimaryPart, a part's id: their ask, 2026-12-22, "the model should have PrimaryPart like roblox studio")
    if (v.g === 'm' && sdPid(v.pp)) o.pp = v.pp;
    // (its Orientation, degrees: their ask, 2026-12-21, "model should also have Orientation in the properties like roblox studio")
    if (v.g === 'm' && Array.isArray(v.o) && v.o.length === 3 && v.o.every(n => sdNum(n, -3600, 3600)) && v.o.some(n => n !== 0)) o.o = v.o.map(n => Math.round(n * 100) / 100);
    // (the objects straight in it: a Script, a value... Their ask, 2026-12-22)
    const kids = sdKids(v.k, 'grp');
    if (kids.length) o.k = kids;
    return SD_INST.marks(v, o);          // (its Tags and Attributes)
  }
  if (Array.isArray(v)) {
    if (v.length < 9 || v.length > 13) return null;
    const [x, y, z, sx, sy, sz, col, kind, collide, ramp, name, ori, props] = v;
    if (![x, y, z].every(n => sdNum(n, -SD_FAR, SD_FAR)) || ![sx, sy, sz].every(n => sdNum(n, 0.01, SD_BIG))) return null;
    if (typeof col !== 'string' || !SD_HEX.test(col) || !SD_KINDS.has(kind) || typeof collide !== 'boolean') return null;
    const out = [x, y, z, sx, sy, sz, col.toLowerCase(), kind, collide, ramp === '+x' || ramp === '-x' || ramp === '+z' || ramp === '-z' ? ramp : 0];
    if (typeof name === 'string' && name.trim()) out[10] = name.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (Array.isArray(ori) && ori.length === 3 && ori.every(n => sdNum(n, -3600, 3600))) {
      const o = ori.map(sdDeg);
      if (o.some(a => a !== 0)) { if (out.length < 11) out[10] = ''; out[11] = o; }
    }
    // its other properties (game/world.js partProps): its shape (Ball, Cylinder, CornerWedge), Transparency, Reflectance,
    // Cast Shadow off, Locked. Only what's not the default is kept
    if (props && typeof props === 'object' && !Array.isArray(props)) {
      const pr = {};
      if (SD_SHAPES.has(props.s)) pr.s = props.s;
      if (sdNum(props.t, 0, 1)) pr.t = Math.round(props.t * 1000) / 1000;
      if (sdNum(props.r, 0, 1) && props.r > 0) pr.r = Math.round(props.r * 1000) / 1000;
      if (props.cs === 0) pr.cs = 0;
      if (props.l === 1) pr.l = 1;
      if (props.a === 0) pr.a = 0;             // (Anchored off: it falls, game/physics.js)
      if (props.cn === 'RangeDoor') pr.cn = 'RangeDoor';      // (its ClassName: walked into, the Shooting Range)
      // (a QueuePad (stood on in the lobby: its GameMode's queue, its Team's side, linked to a QueueScreen by its ScreenId)
      // or a QueueScreen (who's on its pad): game/instances.js. Their ask, 2026-12-21)
      const sid = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(x), hex = x => typeof x === 'string' && /^#[0-9a-f]{6}$/.test(x);
      if (props.cn === 'QueuePad') {
        pr.cn = 'QueuePad';
        pr.qm = Object.prototype.hasOwnProperty.call(STATIONS, props.qm) ? props.qm : '1v1';
        if (Number.isInteger(props.qt) && props.qt > 0 && props.qt < STATIONS[pr.qm].length) pr.qt = props.qt;
        if (sid(props.qs)) pr.qs = props.qs;
      } else if (props.cn === 'QueueScreen') {
        pr.cn = 'QueueScreen';
        if (sid(props.qi)) pr.qi = props.qi;
        if (['B', 'R', 'L', 'T', 'U'].includes(props.qf)) pr.qf = props.qf;
        for (const k of ['qb', 'qc', 'qa']) if (hex(props[k])) pr[k] = props[k];
        if (props.qg === 0) pr.qg = 0;
      } else if (props.cn === 'Camera' || props.cn === 'ThumbnailCamera') {
        // (a Camera (their ask, 2026-12-22: game/view3d.js); a ThumbnailCamera from before it: one with that Name)
        pr.cn = 'Camera';
        if (props.cn === 'ThumbnailCamera') out[10] = 'ThumbnailCamera';
        if (sdNum(props.fov, 1, 120) && props.fov !== 70) pr.fov = Math.round(props.fov * 10) / 10;
      }
      const kids = sdKids(props.k);           // (what's in it: SD_INST)
      if (kids.length) pr.k = kids;
      if (sdPid(props.p)) pr.p = props.p;      // (in a Model or a Folder)
      SD_INST.marks(props, pr);
      if (Object.keys(pr).length) { if (out.length < 11) out[10] = ''; if (out.length < 12) out[11] = 0; out[12] = pr; }
    }
    return out;
  }
  if (v && typeof v === 'object' && ['a', 'b', 'c', 'd', 'f'].includes(v.sp) && [v.x, v.y, v.z].every(n => sdNum(n, -SD_FAR, SD_FAR)) && sdNum(v.yaw, -10, 10)) {
    const o = { sp: v.sp, x: v.x, y: v.y, z: v.z, yaw: v.yaw };
    if (sdPid(v.p)) o.p = v.p;
    return o;
  }
  // (a service, as Roblox Studio's Explorer has them: the StarterGui (their ask, 2026-12-21: the map's ScreenGuis, on the
  // players' screens), Lighting (their ask, 2026-12-22: the sun, the ambient, the fog; a Sky, an Atmosphere, effects in it):
  // game/instances.js's schema, t: svc)
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.u === 'string') return SD_INST.K.svc(v, true);
  // (a Rig (their ask, 2026-12-21: Roblox Studio's Rig, a DPS one and a normal one, its Health set, "inf" too): where it
  // stands, its names, Health and MaxHealth (a number, or 'inf'), its colours, how long till it's back once it's down)
  if (v && typeof v === 'object' && (v.rg === 'd' || v.rg === 'n') && [v.x, v.y, v.z].every(n => sdNum(n, -SD_FAR, SD_FAR)) && sdNum(v.yaw, -10, 10)) {
    const o = { rg: v.rg, x: v.x, y: v.y, z: v.z, yaw: v.yaw }, nm = s => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 32) : '');
    const hp = x => (x === 'inf' ? 'inf' : sdNum(x, 0, 1e6) ? Math.round(x * 100) / 100 : undefined);
    if (nm(v.n)) o.n = nm(v.n);
    if (nm(v.dn)) o.dn = nm(v.dn);
    if (hp(v.mhp) !== undefined) o.mhp = hp(v.mhp);
    if (hp(v.hp) !== undefined) o.hp = hp(v.hp);
    if (Array.isArray(v.c) && v.c.length === 3 && v.c.every(c => typeof c === 'string' && SD_HEX.test(c))) o.c = v.c.map(c => c.toLowerCase());
    if (sdNum(v.rs, 0, 60)) o.rs = Math.round(v.rs * 100) / 100;
    if (sdPid(v.p)) o.p = v.p;
    // (its body (their ask, 2026-12-23: its parts, Motor6Ds, Humanoid): what's been changed in it, put in it, taken out of it, and what else
    // is in the Rig, a Script: instances.js rigList. All of it checked there; no good: a Rig as any other)
    let q = o;
    if (Array.isArray(v.k) || Array.isArray(v.rm)) {
      try { q = SD_INST.K.rig(Object.assign({}, o, { k: Array.isArray(v.k) ? v.k.slice(0, SD_INST.max) : [], rm: Array.isArray(v.rm) ? v.rm.filter(x => typeof x === 'string').slice(0, 200) : [] })); } catch (e) { q = o; }
      if (!Array.isArray(q.k)) delete q.k;
      if (!Array.isArray(q.rm)) delete q.rm;
    }
    return SD_INST.marks(v, q);
  }
  return null;
}
/* a map's own settings (their ask, 2026-12-21: "make anything editable"; game/studio.js SD_THEME): its sky's colours, its
   ground, its roofs; and the light of maps from before Lighting was a service of its own (2026-12-22: sdItem; what these
   say is that map's Lighting till someone changes it: game/lighting.js ofTheme). Colours, numbers from lo to hi, on/off.
   null: back to the game's own */
const SD_THEME = { skyTop: 'col', skyHorizon: 'col', ground: 'col', fog: 'col', hemiSky: 'col', hemiGround: 'col',
  fogNear: [0, 2000], fogFar: [10, 4000], sun: [0, 6], hemi: [0, 3], clouds: 'bool', roofShadow: 'bool' };
/** a map's own settings (name, size, its Lighting), changed by m where it's good */
function sdMeta(m, old) {
  const o = old || { name: 'New map', size: [80, 80], theme: { skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' } };
  const out = { name: o.name, size: o.size.slice(), theme: Object.assign({}, o.theme) };
  if (o.pcam) out.pcam = o.pcam;
  if (!m || typeof m !== 'object') return out;
  // (the Map Studio's camera as it was published: the map's picture is taken from there, unless it has a ThumbnailCamera.
  // Their ask, 2026-12-21: game/ui.js makeMapThumb)
  const pc = m.pcam;
  if (pc && typeof pc === 'object' && Array.isArray(pc.p) && pc.p.length === 3 && pc.p.every(n => sdNum(n, -5000, 5000))
    && Array.isArray(pc.q) && pc.q.length === 4 && pc.q.every(n => sdNum(n, -1, 1)) && sdNum(pc.f, 1, 120))
    out.pcam = { p: pc.p.map(n => Math.round(n * 1000) / 1000), q: pc.q.map(n => Math.round(n * 1e4) / 1e4), f: Math.round(pc.f) };
  if (typeof m.name === 'string' && m.name.trim()) out.name = m.name.trim().replace(/\s+/g, ' ').slice(0, 24);
  if (Array.isArray(m.size) && m.size.length === 2 && m.size.every(n => sdNum(n, 20, 400))) out.size = m.size.map(n => Math.round(n));
  const th = m.theme;
  if (th && typeof th === 'object') {
    for (const [k, ty] of Object.entries(SD_THEME)) {
      if (!(k in th)) continue;
      const v = th[k];
      if (v === null) { if (k !== 'skyTop' && k !== 'skyHorizon' && k !== 'ground') delete out.theme[k]; }
      else if (ty === 'col') { if (typeof v === 'string' && SD_HEX.test(v)) out.theme[k] = v.toLowerCase(); }
      else if (ty === 'bool') { if (typeof v === 'boolean') out.theme[k] = v; }
      else if (sdNum(v, ty[0], ty[1])) out.theme[k] = Math.round(v * 1000) / 1000;
    }
    // (a built-in map's sun's way, kept as it came)
    if (Array.isArray(th.sunDir) && th.sunDir.length === 3 && th.sunDir.every(n => sdNum(n, -1, 1))) out.theme.sunDir = th.sunDir.slice();
  }
  return out;
}
const sdOf = p => (p.sd ? sdDrafts.get(p.sd) || null : null);
function sdSend(s, msg, except) { const t = JSON.stringify(msg); for (const o of s.members.keys()) if (o !== except) o.conn.send(t); }
const sdWho = s => [...s.members].map(([o, w]) => ({ id: o.id, name: o.dn || o.name, c: w.c, colors: o.colors, cam: w.cam || null, sel: w.sel || [] }));
/** a draft, from here or the database (null: there's none) */
async function sdLoad(id) {
  if (sdDrafts.has(id)) return sdDrafts.get(id);
  const d = await Store.get('cmap:d:' + id).catch(() => null);
  if (sdDrafts.has(id)) return sdDrafts.get(id);          // (someone else's open read it meanwhile)
  if (!d) return null;
  // (one of the game's own maps' drafts (they keep its id) from before a draft said what it was made from: it was made
  // from that one, so History's Original can put it back (their ask, 2026-12-22: "my Lobby and ShootingRange already
  // editted and its a mess in studio and I want to be able to restore the original version"))
  if (!d.base && sdBuiltId(id)) d.base = id;
  const s = { d, items: new Map(Array.isArray(d.items) ? d.items : []), members: new Map(), saveT: null };
  sdDrafts.set(id, s);
  return s;
}
/** id, if it's one of the game's own maps (a draft of it keeps its id), else null */
const sdBuiltId = id => (typeof id === 'string' && BUILT_MAPS.some(e => e.id === id) ? id : null);
/** the drafts' list as it's sent: each one made from a built-in map says so (sdLoad) */
const sdIdxOut = () => sdIdx.map(e => Object.assign({}, e, { base: e.base || sdBuiltId(e.id), ed: sdDrafts.has(e.id) ? [...sdDrafts.get(e.id).members.keys()].map(o => o.dn || o.name) : [] }));
function sdIndexSet(d, gone) {
  sdIdx = sdIdx.filter(e => e.id !== d.id);
  if (!gone) sdIdx.push({ id: d.id, name: d.meta.name, base: d.base || null, by: d.by, at: d.at, n: d.items.length, mk: d.made ? d.made.by : null });
  Store.set('cmap:drafts', sdIdx).catch(e => log('map list not saved: ' + e.message));
}
/** the draft to the database: soon (a burst of changes is one save), or now */
function sdSave(s, now) {
  clearTimeout(s.saveT); s.saveT = null;
  const go = () => {
    s.saveT = null;
    s.d.items = [...s.items];
    if (JSON.stringify(s.d).length > SD_BYTES) { sdSend(s, { t: 'sd_err', text: 'The map is too big to save: take some parts out.' }); return; }
    sdIndexSet(s.d);
    Store.set('cmap:d:' + s.d.id, s.d).then(() => sdSend(s, { t: 'sd_saved', rev: s.d.rev }), e => log('map draft not saved: ' + e.message));
  };
  if (now) go(); else s.saveT = setTimeout(go, SD_SAVE_MS);
}
/** a draft nobody has open, read for a moment (its history, an unpublish): out of memory again in a minute */
function sdLater(s) {
  if (s.saveT) sdSave(s, true);
  setTimeout(() => { if (!s.members.size && !s.saveT && sdDrafts.get(s.d.id) === s) sdDrafts.delete(s.d.id); }, 60000);
}
/* Restorable history (their ask, 2026-12-21: "I want the history restoreable"): an entry that starts something (a new
   run of someone's changes, a publish, a restore, the map's start) keeps the map as it was right then (its pre: a
   snapshot's number), gzipped in cmap:s:<map>:<n>, so the Studio's Map History and Create's History can put the draft
   back to it. Only the last SD_SNAPS are kept (an older entry: no Restore); a restore is in the history too, with the map
   from before it, so it can be undone the same way */
const SD_SNAPS = 30;
/** the map as it is now, as a snapshot keeps it */
const sdBody = s => JSON.stringify({ items: [...s.items], meta: s.d.meta });
/** entry e: body (sdBody) kept as how the map was then (e.pre); the same as the last kept: that one */
function sdSnap(s, e, body) {
  const d = s.d, snaps = Array.isArray(d.snaps) ? d.snaps : (d.snaps = []);
  const h = crypto.createHash('sha1').update(body).digest('base64').slice(0, 16), last = snaps[snaps.length - 1];
  if (last && last.h === h) { e.pre = last.n; return; }
  const n = d.snN = (d.snN | 0) + 1;
  snaps.push({ n, h, at: Date.now() });
  e.pre = n;
  Store.set(`cmap:s:${d.id}:${n}`, zlib.gzipSync(body).toString('base64')).catch(err => log('map snapshot not saved: ' + err.message));
  // (the oldest out, and any no entry points at now)
  const used = new Set((d.log || []).map(x => x.pre).concat(n));
  for (let j = snaps.length - 1, kept = 0; j >= 0; j--) {
    const o = snaps[j];
    if (used.has(o.n) && kept < SD_SNAPS) { kept++; continue; }
    snaps.splice(j, 1);
    Store.del(`cmap:s:${d.id}:${o.n}`).catch(() => {});
    for (const x of d.log || []) if (x.pre === o.n) delete x.pre;
  }
}
/** an entry in a draft's history ({ k: 'new' | 'edit' | 'pub' | 'unpub' | 'restore', by, at, ... }), numbered (i), the last
    SD_LOG kept; to everyone with it open. body: the map as it was then (sdBody), to restore it to */
function sdLog(s, e, body) {
  const d = s.d, log = Array.isArray(d.log) ? d.log : (d.log = []);
  e.i = d.logN = (d.logN | 0) + 1;
  if (body) sdSnap(s, e, body);
  log.push(e);
  if (log.length > SD_LOG) log.splice(0, log.length - SD_LOG);
  sdSend(s, { t: 'sd_hist', id: d.id, e });
}
/** where by's changes now go in the history: the entry (its index) of theirs they join, or -1: a new one */
function sdEditAt(s, by) {
  const log = Array.isArray(s.d.log) ? s.d.log : [], now = Date.now();
  for (let j = log.length - 1; j >= 0 && j >= log.length - 12; j--) {
    const e = log[j];
    if (e.k === 'pub' || e.k === 'unpub' || e.k === 'restore') break;
    if (e.k !== 'edit' || e.by !== by || now - e.at > SD_MERGE_MS) continue;
    return j;
  }
  return -1;
}
/** someone's changes in the history: one entry for an editor's changes close together (n: how many, as Undo counts them;
    t0 to at: when), moved to the end as it grows; a publish between starts a new one. pre: the map from before them
    (sdBody), for a new one's Restore */
function sdLogEdit(s, by, steps, pre) {
  const d = s.d, log = Array.isArray(d.log) ? d.log : (d.log = []), now = Date.now(), j = sdEditAt(s, by);
  if (j >= 0) {
    const e = log[j];
    e.at = now; e.n += steps;
    if (j !== log.length - 1) { log.splice(j, 1); log.push(e); }
    if (steps) sdSend(s, { t: 'sd_hist', id: d.id, e });
    return;
  }
  sdLog(s, { k: 'edit', by, at: now, t0: now, n: steps }, pre || null);
}
/** the draft put back to how it was at entry i of its history (its pre); null, or what went wrong */
async function sdRestore(s, i, by) {
  const d = s.d, e = (d.log || []).find(x => x.i === i);
  if (!e || !e.pre) return 'That point in the history can\'t be restored any more.';
  const raw = await Store.get(`cmap:s:${d.id}:${e.pre}`).catch(() => null);
  let o = null;
  try { o = raw && JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')); } catch (err) { o = null; }
  if (!o || !Array.isArray(o.items)) return 'That point in the history can\'t be restored any more.';
  if (sdDrafts.get(d.id) !== s) return 'That map is gone.';
  const items = [];
  for (const x of o.items) {
    if (!Array.isArray(x) || typeof x[0] !== 'string' || !SD_IID.test(x[0])) continue;
    const v = sdItem(x[1]);
    if (v) items.push([x[0], v]);
  }
  const pre = sdBody(s), at = Date.now(), when = e.k === 'edit' ? e.t0 || e.at : e.at;
  s.items = new Map(items);
  d.meta = sdMeta(o.meta, null);
  d.rev++; d.at = at; d.by = by;
  sdLog(s, { k: 'restore', by, at, to: i, toK: e.k, toAt: when, toBy: e.by || null }, pre);
  sdSend(s, { t: 'sd_reset', id: d.id, items, meta: d.meta, rev: d.rev, by, when });
  sdSave(s);
  log(`${by} restored map ${d.id} to how it was at ${new Date(when).toISOString()}`);
  return null;
}
/** the draft put back to the game's own map it was made from (their ask, 2026-12-21: "restore the original"; m.init: that
    map as the game has it, made into the Studio's items by game/studio.js initFrom). In the history as a restore (toK
    'orig'), with the map from before it, so that can be restored again */
function sdOrig(p, m) {
  const s = sdOf(p);
  if (!s || !isStaff(p)) return;
  const d = s.d, init = m.init && typeof m.init === 'object' ? m.init : null;
  if (!d.base) { p.conn.send({ t: 'sd_err', text: 'This map wasn\'t made from one of the game\'s own maps.' }); return; }
  if (!init || !Array.isArray(init.items)) return;
  if (limited('p:' + p.id, 'sdorig', 6, 60000)) { p.conn.send({ t: 'sd_err', text: 'Wait a moment before restoring again.' }); return; }
  sdOrigApply(s, sdOrigItems(init.items), init.meta, p.dn || p.name);
}
/** a draft's Studio items from a game's (sdOrig's init.items: [[id, item]]), each checked */
function sdOrigItems(list) {
  const items = [], seen = new Set();
  for (const e of (Array.isArray(list) ? list : []).slice(0, SD_MAX)) {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || !SD_IID.test(e[0]) || seen.has(e[0])) continue;
    const v = sdItem(e[1]);
    if (v) { items.push([e[0], v]); seen.add(e[0]); }
  }
  return items;
}
/** draft s put back to its original (items, meta), by: in its history as a restore, with the map from before it */
function sdOrigApply(s, items, meta, by) {
  const d = s.d, pre = sdBody(s), at = Date.now();
  s.items = new Map(items);
  d.meta = sdMeta(meta, null);
  d.rev++; d.at = at; d.by = by;
  sdLog(s, { k: 'restore', by, at, toK: 'orig', base: d.base }, pre);
  sdSend(s, { t: 'sd_reset', id: d.id, items, meta: d.meta, rev: d.rev, by, when: 0, orig: d.base });
  sdSave(s);
  log(`${by} put map ${d.id} back to the game's own ${d.base}`);
}
/* the game's own maps as the Studio makes them into items (their ask, 2026-12-21: History's "original" row, on the website
   too, "lets you restore the original one like other restore"). The website can't make them (the game's maps.js does, in
   the game): a Studio that opens a draft made from one sends it ('sd_origsnap'), kept here (cmap:orig:<base>) till it
   changes. The website's Original restores from it (maporig); none yet: it opens the Studio to do it there */
const sdOrigs = new Map();          // base -> { items, meta, h } (null: looked for, none)
async function sdOrigGet(base) {
  if (sdOrigs.has(base)) return sdOrigs.get(base);
  let v = null;
  try { v = await Store.get('cmap:orig:' + base); } catch (e) { v = null; }
  const o = v && Array.isArray(v.items) ? v : null;
  sdOrigs.set(base, o);
  return o;
}
async function sdOrigSnap(p, m) {
  const base = typeof m.base === 'string' ? m.base : '', init = m.init && typeof m.init === 'object' ? m.init : null;
  if (!isStaff(p) || !BUILT_MAPS.some(e => e.id === base) || !init) return;
  if (limited('p:' + p.id, 'sdosnap', 10, 60000)) return;
  const items = sdOrigItems(init.items);
  if (!items.length) return;
  const meta = sdMeta(init.meta, null), h = crypto.createHash('sha1').update(JSON.stringify([items, meta])).digest('hex').slice(0, 16);
  const old = await sdOrigGet(base);
  if (old && old.h === h) return;
  const o = { items, meta, h, at: Date.now() };
  sdOrigs.set(base, o);
  await Store.set('cmap:orig:' + base, o);
}
/** a draft's history, for the Map Studio's list (game/studioui.js) */
async function sdHist(p, m) {
  const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
  if (!id) return;
  const s = await sdLoad(id);
  if (s && !s.members.size) sdLater(s);
  if (!p.conn.dead) p.conn.send({ t: 'sd_hist', id, log: s ? s.d.log || [] : [], made: s ? s.d.made || null : null });
}
function sdList(p) {
  p.conn.send({ t: 'sd_list', drafts: sdIdxOut(), live: cmapList });
}
/** p opens a draft (m.id); one that isn't there yet starts as the map the game sent (m.init: a built-in one, or a new map's start) */
async function sdOpen(p, m) {
  const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
  if (!id) return;
  if (p.sd) sdClose(p);
  let s = await sdLoad(id);
  if (!s) {
    const init = m.init && typeof m.init === 'object' ? m.init : null;
    if (!init) { p.conn.send({ t: 'sd_err', text: 'That map is gone.' }); return; }
    const items = [];
    if (Array.isArray(init.items)) for (const e of init.items.slice(0, SD_MAX)) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || !SD_IID.test(e[0])) continue;
      const v = sdItem(e[1]);
      if (v) items.push([e[0], v]);
    }
    const by = p.dn || p.name, at = Date.now(), base = typeof init.base === 'string' && SD_ID.test(init.base) ? init.base : null;
    const d = { id, base, meta: sdMeta(init.meta), items, rev: 0, by, at, made: { by, at }, log: [], logN: 0 };
    s = sdDrafts.get(id);
    if (!s) { s = { d, items: new Map(items), members: new Map(), saveT: null }; sdDrafts.set(id, s); sdLog(s, { k: 'new', by, at, base }, sdBody(s)); sdSave(s, true); log(`${p.name} started map ${id} in the studio`); }
  }
  if (p.conn.dead || !conns.has(p.conn)) return;
  const used = new Set([...s.members.values()].map(w => w.c));
  const c = SD_COLS.find(x => !used.has(x)) || SD_COLS[s.members.size % SD_COLS.length];
  s.members.set(p, { c, cam: null, sel: [] });
  p.sd = id;
  p.conn.send({ t: 'sd_open', id, base: s.d.base, meta: s.d.meta, items: [...s.items], rev: s.d.rev, who: sdWho(s), me: c, live: cmapList.some(e => e.id === id), log: s.d.log || [], made: s.d.made || null });
  sdSend(s, { t: 'sd_who', add: { id: p.id, name: p.dn || p.name, c, colors: p.colors, cam: null, sel: [] } }, p);
  log(`${p.name} is editing map ${id} (${s.members.size} editing)`);
}
/** a script's Source, as someone's typed it (t). on: the fingerprint of the version they had. What somebody else has typed in it meanwhile
    stays: instances.js instMerge. The last dozen versions are kept for that, while the map's open */
function sdTyped(s, iid, path, t, on) {
  const it = s.items.get(iid);
  let l = (Array.isArray(it) ? it[12] && it[12].k : it.k) || [], o = null;
  for (const i of path) { o = l.find(k => k.i === i); if (!o) return t; l = o.k || []; }
  if (typeof t !== 'string' || typeof on !== 'string') return t;
  const cur = o.src || '', key = iid + '/' + path.join('/'), all = s.typed || (s.typed = new Map()), l2 = all.get(key) || [], had = on !== SD_INST.sum(cur) && l2.find(x => x.h === on), out = had ? SD_INST.merge(had.t, cur, t) : t;
  for (const x of [cur, t, out]) { const h = SD_INST.sum(x), i = l2.findIndex(y => y.h === h); if (i >= 0) l2.splice(i, 1); l2.push({ h, t: x }); }
  all.set(key, l2.slice(-12));
  return out;
}
/** p's changes ({ seq, ops, st }): in, in the order they came, and out to everyone editing (p too, with p's seq). st: how many
    changes they are for the history (a drag's stream as it moves: none, its end: one) */
function sdOps(p, m) {
  const s = sdOf(p);
  if (!s || !Array.isArray(m.ops) || m.ops.length > 2000) return;
  const done = [];
  let full = false;
  // (the start of someone's new run of changes: the map from before it, for its Restore)
  const pre = sdEditAt(s, p.dn || p.name) < 0 ? sdBody(s) : null;
  for (const op of m.ops) {
    if (!Array.isArray(op)) continue;
    const k = op[0], iid = op[1];
    if (k === 'a' || k === 's') {
      const v = sdItem(op[2]);
      if (typeof iid !== 'string' || !SD_IID.test(iid) || !v) continue;
      if (k === 's' && !s.items.has(iid)) continue;          // (someone took it out meanwhile: gone stays gone)
      if (!s.items.has(iid) && s.items.size >= SD_MAX) { full = true; continue; }
      s.items.set(iid, v); done.push([k, iid, v]);
    } else if (k === 'k') {
      // (a script's Source as it's typed (game/studiocode.js): only it, so nobody's other changes to the same service go)
      const path = Array.isArray(op[2]) && op[2].length <= 14 && op[2].every(i => typeof i === 'string') ? op[2] : null;
      if (!path || op[3] !== 'src' || !s.items.has(iid)) continue;
      const set = t => { const v = SD_INST.K.set(s.items.get(iid), path, 'src', t); if (v) { s.items.set(iid, v); done.push(['k', iid, path, 'src', t]); } return !!v; };
      if (!set(sdTyped(s, iid, path, op[4], op[5]))) set(op[4]);          // (both together too long: the later one's)
    } else if (k === 'd') {
      if (typeof iid === 'string' && s.items.delete(iid)) done.push(['d', iid]);
    } else if (k === 'm') {
      s.d.meta = sdMeta(op[1], s.d.meta); done.push(['m', s.d.meta]);
    }
  }
  if (full) p.conn.send({ t: 'sd_err', text: `A map holds ${SD_MAX} parts at most.` });
  if (done.length) {
    s.d.rev++; s.d.at = Date.now(); s.d.by = p.dn || p.name;
    sdLogEdit(s, s.d.by, m.st === undefined ? 1 : Math.min(50, Math.max(0, m.st | 0)), pre);
    sdSave(s);
  }
  sdSend(s, { t: 'sd_op', by: p.id, seq: m.seq | 0, ops: done, rev: s.d.rev });
}
function sdClose(p) {
  const s = sdOf(p);
  p.sd = null;
  if (!s) return;
  s.members.delete(p);
  sdSend(s, { t: 'sd_who', del: p.id });
  if (!s.members.size) {
    if (s.saveT) sdSave(s, true);
    setTimeout(() => { if (!s.members.size && !s.saveT && sdDrafts.get(s.d.id) === s) sdDrafts.delete(s.d.id); }, 60000);
  }
}
function cmapsTell(extra) {
  const t = JSON.stringify(Object.assign({ t: 'cmaps', l: cmapList }, extra || {}));
  for (const c of conns) c.send(t);
}
/** Publish: the draft p has open is the map people play now. m.wp: where bots wander on it (the game works them out) */
/** a draft made into a map the game plays (what Publish sends every game, what Export saves into the game's maps folder):
    { def } or { err }. rev, by, at: its version, who and when */
function sdDef(s, m, rev, by, at) {
  const d = s.d, boxes = [], sp = { a: [], b: [], c: [], d: [], f: [] };
  // (the lobby and the Shooting Range: places, not arenas. Theirs: no sides' starts needed, and the game keeps its own
  // of the place (where the lobby's walkers go, the range's firing line): game/mapstore.js place)
  const place = d.id === 'lobby' || d.id === 'range' ? d.id : null;
  // (a part's name goes only where a ProximityPrompt's Teleport looks for it: game/instances.js)
  const tpTo = new Set(), tps = l => { for (const k of l || []) { if (k.c === 'ProximityPrompt' && k.act === 'tp' && k.arg) tpTo.add(k.arg.trim()); if (k.k) tps(k.k); } };
  for (const v of s.items.values()) tps(Array.isArray(v) ? v[12] && v[12].k : v && v.k);
  let mx = 10, mz = 10;            // (how far out it reaches: its size, for its picture, its ground and its bots. No edge: open)
  const rigs = [], ui = [];        // (its Rigs; its StarterGui's ScreenGuis: game/rigs.js, game/instances.js)
  let light = null;                // (its Lighting: game/lighting.js. None: an older map's, what its theme says)
  let start = null;                // (its StarterPlayer's CharacterWalkSpeed and CharacterJumpHeight, its Gravity: game/rbx_game.js; studio.js def makes the same)
  const rigIds = [];
  const ids = [];                  // (its parts' ids: they go along only if something in it goes by them, a weld's Part0 and Part1: game/welds.js)
  let byId = false;
  const cams = [];                 // (its Cameras, which aren't parts of the game: what a ViewportFrame's CurrentCamera sees by: game/view3d.js)
  // (what's in a Rig, a sword in its hand: the last of the parts, inRigs of them. A match has no Rigs, so not those either: game/mapstore.js norm)
  const upOf = v => sdPid(Array.isArray(v) ? v[12] && v[12].p : v && v.p), inRig = v => { for (let p = upOf(v), n = 0; p && n < 64; n++) { const g = s.items.get(p); if (!g) return false; if (g.rg) return true; p = upOf(g); } return false; };
  const lastOf = new Set(); let inRigs = 0;
  if ([...s.items.values()].some(v => v && v.rg)) for (const [iid, v] of s.items) if (Array.isArray(v) && inRig(v)) lastOf.add(iid);
  for (const [iid, v] of lastOf.size ? [...s.items].sort((a, b) => lastOf.has(a[0]) - lastOf.has(b[0])) : s.items) {
    if (Array.isArray(v) && v[12] && v[12].cn === 'Camera' && v[10] !== 'ThumbnailCamera') { cams.push([iid, v[0], v[1], v[2], Array.isArray(v[11]) ? v[11] : 0, v[12].fov || 70]); continue; }
    if (v && v.u) {
      if (v.u === 'sgui') { if (Array.isArray(v.k)) ui.push(...v.k); }
      else if (v.u === 'light' && !light) { light = Object.assign({}, v); delete light.u; }
      else if (v.u === 'splayer' && (v.ws !== undefined || v.jh !== undefined)) start = Object.assign(start || {}, { ws: v.ws, jh: v.jh });
      else if (v.u === 'ws' && v.gv !== undefined) start = Object.assign(start || {}, { gv: v.gv });
      continue;
    }
    if (v && (v.rg === 'd' || v.rg === 'n')) {
      const r = { t: v.rg, x: v.x, y: v.y, z: v.z, yaw: v.yaw };
      for (const k of ['n', 'dn', 'hp', 'mhp', 'c', 'rs', 'rm']) if (v[k] !== undefined) r[k] = v[k];
      const lk = SD_INST.look(v);          // (how its body looks, where its colours don't say it)
      if (lk) r.lk = lk;
      rigs.push(r); rigIds.push(iid);
      mx = Math.max(mx, Math.abs(v.x) + 2); mz = Math.max(mz, Math.abs(v.z) + 2);
      continue;
    }
    if (Array.isArray(v)) {
      // (no names but those; a turned part's orientation, its other properties (not what Model or Folder it's in: the
      // Studio's alone))
      const b = v.slice(0, 10), nm = typeof v[10] === 'string' && (tpTo.has(v[10]) || (v[12] && v[12].cn === 'Camera')) ? v[10] : 0;
      if (nm) b[10] = nm;
      if (Array.isArray(v[11])) { b[10] = nm; b[11] = v[11]; }
      let pr = v[12];
      if (pr && pr.p) { pr = Object.assign({}, pr); delete pr.p; if (!Object.keys(pr).length) pr = null; }
      if (pr) { b[10] = nm; b[11] = Array.isArray(v[11]) ? v[11] : 0; b[12] = pr; }
      boxes.push(b); ids.push(iid);
      if (lastOf.has(iid)) inRigs++;
      if (pr && (pr.k || []).some(k => SD_INST.welds(k.c))) byId = true;
      const r = Array.isArray(v[11]) ? Math.hypot(v[3], v[4], v[5]) / 2 : 0;
      mx = Math.max(mx, Math.abs(v[0]) + (r || v[3] / 2)); mz = Math.max(mz, Math.abs(v[2]) + (r || v[5] / 2));
    } else if (v && sp[v.sp]) { sp[v.sp].push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw }); mx = Math.max(mx, Math.abs(v.x) + 2); mz = Math.max(mz, Math.abs(v.z) + 2); }
  }
  const size = [Math.ceil(mx * 2 + 4), Math.ceil(mz * 2 + 4)];
  if (!place && (!sp.a.length || !sp.b.length)) return { err: 'Place a blue and a red start first.' };
  const hx = size[0] / 2 + 50, hz = size[1] / 2 + 50;
  const wp = Array.isArray(m.wp) ? m.wp.filter(w => Array.isArray(w) && sdNum(w[0], -hx, hx) && sdNum(w[1], -hz, hz)).slice(0, 80).map(w => [w[0], w[1]]) : [];
  const def = { id: d.id, name: d.meta.name, size, open: 1, theme: d.meta.theme, boxes,
    spawns: { a: sp.a, b: sp.b, ffa: sp.f.length >= 4 ? sp.f : sp.a.concat(sp.b, sp.c, sp.d, sp.f) },
    exits: [], waypoints: wp.length ? wp : [[0, 0]], custom: 1, base: d.base || null, rev, by, at };
  if (cams.length) def.cams = cams.slice(0, 200);
  if (inRigs) def.inRigs = inRigs;
  // (scripts in it (their ask, 2026-12-22): what they go by, its parts' Names, its Models and Folders, its services: instances.js instTree)
  const tree = SD_INST.tree(s.items, ids, (def.cams || []).map(c => c[0]), rigIds.slice(0, 200));
  if (tree) def.tree = tree;
  // (its Attachments that are in no part, and what's in them: their ask, 2026-12-23)
  const loose = SD_INST.loose(s.items, ids, rigIds.slice(0, 200));
  if (loose.length) def.loose = loose;
  if (byId || tree) def.ids = ids;
  // (what's in its Rigs: in the tree; with none, on them: a draft made from this one has it all)
  if (!tree) rigs.forEach((r, i) => { const k = s.items.get(rigIds[i]).k; if (k) r.k = k; });
  if (start) def.start = start;
  if (d.meta.pcam) def.pcam = d.meta.pcam;          // (its picture's camera, game/ui.js makeMapThumb)
  if (sp.c.length) def.spawns.c = sp.c;
  if (sp.d.length) def.spawns.d = sp.d;          // (yellow: a fourth side's, their ask 2026-12-17)
  if (rigs.length) def.rigs = rigs.slice(0, 200);
  if (ui.length) def.ui = sdKids(ui, 'sgui');
  if (light) def.light = light;
  // (a place: where people appear is its first start, of any colour; none, the place's own)
  if (place) { def.place = place; def.starts = sp.f.concat(sp.a, sp.b, sp.c, sp.d).slice(0, 1); }
  return { def, n: boxes.length };
}
async function sdPublish(p, m) {
  const s = sdOf(p);
  if (!s) return;
  const d = s.d;
  const chk = sdDef(s, m, 0, '', 0);
  if (!chk.def) { p.conn.send({ t: 'sd_err', text: chk.err }); return; }
  // (the version never goes back, not even after an Unpublish: a game that kept the last one fetches this one. d.pubs: the last)
  const old = cmapList.find(e => e.id === d.id), rev = Math.max(old ? old.rev : 0, d.pubs | 0) + 1, at = Date.now();
  d.pubs = rev;
  const { def, n } = sdDef(s, m, rev, p.dn || p.name, at), boxes = { length: n };
  await Store.set('cmap:l:' + d.id, def);
  cmapCache.set(d.id, def);
  cmapList = cmapList.filter(e => e.id !== d.id).concat({ id: d.id, name: def.name, rev, by: def.by, at, base: def.base });
  await Store.set('cmap:list', cmapList);
  rbMapNew(d.id);
  cmapsTell({ by: p.dn || p.name, pub: d.id });
  sdLog(s, { k: 'pub', by: def.by, at, rev, n: boxes.length }, sdBody(s));          // (the version published, to restore)
  sdSave(s);
  log(`${p.name} published map ${d.id} (${def.name}: ${boxes.length} parts)`);
}
/** Export (their ask, 2026-12-21: "the map be able to be export and then save into original in the Web Rivals folder and
    update the game's map"): the open draft as a map file, for game/studio.js to save as game/maps/<id>.json in the game's
    folder. server.js reads that folder when it starts (MAP_FILES): a game's own map with its id is that one from then on */
function sdExport(p, m) {
  const s = sdOf(p);
  if (!s || !isStaff(p)) return;
  const d = s.d, at = Date.now(), r = sdDef(s, m, 0, p.dn || p.name, at);
  if (!r.def) { p.conn.send({ t: 'sd_err', text: r.err }); return; }
  delete r.def.custom; delete r.def.rev;
  const file = { v: 1, id: d.id, name: d.meta.name, base: d.base || null, by: p.dn || p.name, at, def: r.def, studio: { items: [...s.items], meta: d.meta } };
  p.conn.send({ t: 'sd_export', id: d.id, file });
  log(`${p.name} exported map ${d.id}`);
}
async function sdUnpublish(p, m) {
  const id = typeof m.id === 'string' ? m.id : '';
  if (!cmapList.some(e => e.id === id)) return;
  cmapList = cmapList.filter(e => e.id !== id);
  cmapCache.delete(id);
  await Store.set('cmap:list', cmapList);
  await Store.del('cmap:l:' + id).catch(() => {});
  rbMapNew(id);
  cmapsTell({ by: p.dn || p.name, unpub: id });
  // (in its history: unless it's being deleted, draft and all)
  const s = await sdLoad(id).catch(() => null);
  if (s) { sdLog(s, { k: 'unpub', by: p.dn || p.name, at: Date.now() }); if (s.members.size) sdSave(s); else { sdSave(s, true); sdLater(s); } }
  log(`${p.name} unpublished map ${id}`);
}
/** the Owner: a draft (and its published map) gone for good */
async function sdDelete(p, m) {
  const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : '';
  if (!id) return;
  const s = sdDrafts.get(id);
  if (s) { clearTimeout(s.saveT); s.saveT = null; for (const o of [...s.members.keys()]) { o.conn.send({ t: 'sd_gone', id, by: p.dn || p.name }); o.sd = null; } sdDrafts.delete(id); }
  // (its history's snapshots too)
  const old = s ? s.d : await Store.get('cmap:d:' + id).catch(() => null);
  for (const o of (old && Array.isArray(old.snaps) ? old.snaps : [])) Store.del(`cmap:s:${id}:${o.n}`).catch(() => {});
  await Store.del('cmap:d:' + id).catch(() => {});
  const e = sdIdx.find(x => x.id === id);
  if (e) sdIndexSet({ id }, true);
  if (cmapList.some(x => x.id === id)) await sdUnpublish(p, { id });
  if (mpicIdx[id]) { delete mpicIdx[id]; mpicCache.delete(id); Store.del('mpic:' + id).catch(() => {}); mpicSaveIdx(); }
  log(`${p.name} deleted map ${id}`);
  sdList(p);
}
// ------------------------------------------------------------------ the Map Studio's page, and Create (the website's)
/* The Map Studio is the website's (their ask, 2026-12-17: "I want the edit maps is in website's create section and not in
   game"; Maps for Each Mode too, out of the game's Admin Tools): Create (/create, game/site.js) lists the maps, and its Edit
   opens the Studio's own page (/studio?map=<id>, game/studiopage.js). That page runs the game's engine but no game: it says
   hello as a studio (studioHello), so it joins no server, nobody sees it in one, and the account's game somewhere else
   isn't taken over by it (one game per account is for playing). Each map's picture (Create's cards, Maps for Each Mode) is
   drawn by the Studio's page and kept here (mpic:<id>; mpic:idx: when each was drawn) */
/* the maps folder (their ask, 2026-12-21: a map exported from the Map Studio "save into original in the Web Rivals folder
   and update the game's map"): game/maps/<id>.json, each a map the Studio's Export made (sdExport). One with a game's own map's
   id (lobby, range, arena...) is that map from then on; any other is a new map of the game's. Read when the server starts,
   and again when the folder changes; the game gets them as /game/mapfiles.js (MAP_FILES, game/mapstore.js) */
const MAPS_DIR = path.join(ROOT, 'game', 'maps');      // (in game: Publish.bat sends game\ up)
let mapFiles = {}, mapFilesJs = 'const MAP_FILES = {};\n';
function mapFilesRead() {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(MAPS_DIR).filter(n => /^[a-z0-9_-]{1,24}\.json$/.test(n)).sort(); } catch (e) { names = []; }
  for (const n of names) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(MAPS_DIR, n), 'utf8')), id = n.slice(0, -5);
      if (!j || typeof j !== 'object' || !j.def || !Array.isArray(j.def.boxes)) { console.log(`maps/${n}: not a map the Studio exported, skipped`); continue; }
      j.def.id = id;
      out[id] = { id, name: typeof j.name === 'string' ? j.name.slice(0, 40) : id, at: +j.at || 0, by: typeof j.by === 'string' ? j.by.slice(0, 40) : '', def: j.def, studio: j.studio || null };
    } catch (e) { console.log(`maps/${n}: couldn't be read (${e.message}), skipped`); }
  }
  mapFiles = out;
  mapFilesJs = '/* the maps folder (server.js mapFilesRead): the maps exported from the Map Studio */\nconst MAP_FILES = ' + JSON.stringify(out).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ';\n';
  if (names.length) console.log(`maps folder: ${Object.keys(out).length} map${Object.keys(out).length === 1 ? '' : 's'} (${Object.keys(out).join(', ')})`);
}
mapFilesRead();
try { let t = null; fs.watch(MAPS_DIR, () => { clearTimeout(t); t = setTimeout(mapFilesRead, 400); }); } catch (e) { /* no folder yet: read again at the next start */ }
const BUILT_MAPS = (() => {          // (the game's own maps, game/maps.js: their ids and names)
  try {
    const l = [...fs.readFileSync(path.join(ROOT, 'game', 'maps.js'), 'utf8').matchAll(/id: '([a-z0-9_-]+)', name: '([^']+)'/g)].map(m => ({ id: m[1], name: m[2] }));
    for (const e of Object.values(mapFiles)) { const o = l.find(x => x.id === e.id); if (o) o.name = e.name; else if (e.id !== 'lobby' && e.id !== 'range') l.push({ id: e.id, name: e.name }); }
    return l;
  } catch (e) { return []; }
})();
const MODE_DEFAULTS = (() => {       // (game/modemaps.js MODE_MAP_DEFAULTS: a mode's maps till an admin says otherwise)
  const out = {};
  try {
    const t = fs.readFileSync(path.join(ROOT, 'game', 'modemaps.js'), 'utf8'), a = t.indexOf('const MODE_MAP_DEFAULTS'), b = t.indexOf('};', a);
    if (a >= 0) for (const m of t.slice(a, b).matchAll(/^\s*'?([a-z0-9]+)'?: \[([^\]]*)\]/gm)) out[m[1]] = [...m[2].matchAll(/'([a-z0-9_-]+)'/g)].map(x => x[1]);
  } catch (e) { /* none: every map in every mode */ }
  return out;
})();
/** a Studio page's hello: its login (the Owner's or an admin's), checked; no server to join */
async function studioHello(p, m) {
  p.studio = true;
  p.did = typeof m.did === 'string' && DID.test(m.did) ? m.did : null;
  p.colors = cleanColors(m.colors);
  const a = Store.on && isToken(m.tok) ? await sessionAccount(m.tok).catch(() => null) : null;
  await bansLoad().catch(() => null);
  if (p.conn.dead) return;
  const b = banOn(a && a.key, p.did);
  if (b) { sendOut(p, banMsg(b)); return; }
  p.acct = a ? a.key : null; p.uname = a ? a.name : null; p.uid = a ? a.id || null : null; p.dn = a ? shownName(a) : null; p.role = roleOf(a);
  p.name = p.want = p.dn || 'Guest';
  if (!isStaff(p)) { p.conn.send({ t: 'studio_no', why: a ? 'staff' : 'login' }); return; }
  p.conn.send({ t: 'studio_ok', id: p.id, name: p.name, role: p.role, v: VERSION, cm: cmapList, mm: modeMaps, pics: mpicIdx, built: BUILT_MAPS.map(e => e.id) });
  log(`${p.name} opened the Map Studio`);
}
/** someone on the website, as the Studio's functions want a player (their name; nothing to send them) */
const asPlayer = me => ({ id: 0, name: me.name, dn: shownName(me), role: roleOf(me), sd: null, conn: { send() {}, close() {}, dead: true } });
/** which maps each mode votes on, changed (m: { mode: [map ids] }; null: the games' own): kept, and every game told */
function modeMapsSet(m, by) {
  modeMaps = cleanModeMaps(m);
  Store.set('cfg:modemaps', modeMaps).catch(e => log('mode maps not saved: ' + e.message));
  const t = JSON.stringify({ t: 'modemaps', m: modeMaps, by });
  for (const c of conns) c.send(t);
  log(`${by} changed the maps for each mode`);
}
let mpicIdx = {};                    // map id -> when its picture was drawn
const mpicCache = new Map();
let mpicSaveT = null;
function mpicSaveIdx() { clearTimeout(mpicSaveT); mpicSaveT = setTimeout(() => Store.set('mpic:idx', mpicIdx).catch(e => log('map pictures\' list not saved: ' + e.message)), 1500); }
/** a map's picture from the Studio's page ({ id, d: a JPEG data URL }): one of the game's maps, a draft or a published one */
function mpicPut(p, m) {
  const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
  if (!id || typeof m.d !== 'string' || m.d.length > 260000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.d)) return;
  if (!BUILT_MAPS.some(e => e.id === id) && !sdIdx.some(e => e.id === id) && !cmapList.some(e => e.id === id)) return;
  if (limited('p:' + p.id, 'mpic', 40, 600000)) return;
  const at = Date.now();
  mpicIdx[id] = at;
  mpicCache.set(id, { d: m.d, at });
  if (mpicCache.size > 60) mpicCache.delete(mpicCache.keys().next().value);
  Store.set('mpic:' + id, { d: m.d, at }).catch(e => log('map picture not saved: ' + e.message));
  mpicSaveIdx();
}
async function mpicFile(req, res, id) {
  let e = mpicCache.get(id);
  if (!e && mpicIdx[id]) { e = await Store.get('mpic:' + id).catch(() => null); if (e) mpicCache.set(id, e); }
  if (!e) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end(); return; }
  const buf = Buffer.from(String(e.d).split(',')[1] || '', 'base64');
  const v = new URL(req.url, 'http://x').searchParams.get('v');
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': buf.length, 'Cache-Control': v ? 'public, max-age=604800, immutable' : 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : buf);
}
// ------------------------------------------------------------------ textures (uploaded in the Map Studio: SOCIAL.texup)
const TEX_MAX = 640 * 1024;          // bytes a texture can be (its base64 under the database's 1 MB a request: Upstash's)
const TEX_LIST = 600;                // textures kept in the list
let texIdx = [];                     // [{ id, n (its name), by, at, w, h }], the newest first
const texCache = new Map();
/** /tex/<id>: an uploaded texture's picture (anyone's game draws them: a published map's) */
async function texFile(req, res, id) {
  let e = texCache.get(id);
  if (!e) { e = await Store.get('tex:' + id).catch(() => null); if (e) { texCache.set(id, e); if (texCache.size > 80) texCache.delete(texCache.keys().next().value); } }
  if (!e) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end(); return; }
  const buf = Buffer.from(e.d, 'base64');
  res.writeHead(200, { 'Content-Type': 'image/' + e.t, 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : buf);
}
/** a published map, for a game that hasn't got it (or has an older one) */
async function cmapSend(p, id) {
  if (typeof id !== 'string' || !cmapList.some(e => e.id === id)) return;
  let def = cmapCache.get(id);
  if (!def) { def = await Store.get('cmap:l:' + id).catch(() => null); if (def) cmapCache.set(id, def); }
  if (def && !p.conn.dead) p.conn.send({ t: 'cmap', id, def });
}
// ------------------------------------------------------------------ challenges (a 1v1)
/* The player card's Challenge (their ask, 2026-12-09, as Rivals'): a 1v1 against someone in your
   server who isn't in a match. They have DUEL_MS to accept; then it's an ordinary 1v1 (its map vote
   first) from wherever the two of them are. One challenge out at a time: a new one takes the last
   one back. Two players who challenge each other have both said yes. */
const DUEL_MS = 20000;
/** p's challenge, taken back: its prompt goes from the other's screen */
function duelOut(p) {
  if (!p.duel) return;
  const t = p.room && p.room.players.get(p.duel.to);
  if (t) t.conn.send({ t: 'duelx', id: p.id });
  p.duel = null;
}
/** p is busy now (st 'busy': a match) or gone (st 'gone'): their challenge goes, and whoever had
    challenged them hears why */
function duelDrop(p, st) {
  duelOut(p);
  if (p.room) for (const o of p.room.players.values()) if (o.duel && o.duel.to === p.id) { o.duel = null; o.conn.send({ t: 'duels', id: p.id, st }); }
}
async function duelAsk(p, id) {
  const now = Date.now(), t = p.room && p.room.players.get(id);
  if (!t || t === p || p.match || p.kicked) return;
  if (now - (p.duelT || 0) < 800) return;                     // (one click at a time)
  p.duelT = now;
  const tell = st => p.conn.send({ t: 'duels', id: t.id, st });
  if (t.match) return tell('busy');
  if (t.duel && t.duel.to === p.id && now < t.duel.until) return duelGo(t, p);
  if (p.duel && p.duel.to === t.id && now < p.duel.until) return tell('sent');
  // (someone who blocked you never sees your challenges; nor someone whose Challenge Requests setting
  // (dq: 2 everyone, 1 friends, 0 nobody) leaves you out)
  if (t.dq === 0) return tell('closed');
  if (t.dq === 1 && !(t.acct && p.acct)) return tell('closed');
  if (t.acct && p.acct) {
    const ta = await getAccount(t.acct).catch(() => null);
    if (ta && soc(ta).b.includes(p.acct)) return tell('blocked');
    if (t.dq === 1 && !(ta && inList(soc(ta).f, p.acct))) return tell('closed');
    if (p.conn.dead || p.match || t.match || !t.room || t.room !== p.room) return;
  }
  duelOut(p);
  p.duel = { to: t.id, until: now + DUEL_MS };
  t.conn.send({ t: 'duel', id: p.id, name: p.name, colors: p.colors, ms: DUEL_MS });
  tell('sent');
}
/** p answers c's challenge (ok: accepted) */
function duelAnswer(p, id, ok) {
  const c = p.room && p.room.players.get(id), now = Date.now();
  if (!c || !c.duel || c.duel.to !== p.id) { p.conn.send({ t: 'duelx', id, gone: 1 }); return; }
  const was = c.duel;
  c.duel = null;
  if (now >= was.until) { c.conn.send({ t: 'duels', id: p.id, st: 'late' }); p.conn.send({ t: 'duelx', id, gone: 1 }); return; }
  if (!ok) { c.conn.send({ t: 'duels', id: p.id, st: 'no' }); return; }
  if (c.match || p.match) { c.conn.send({ t: 'duels', id: p.id, st: 'busy' }); p.conn.send({ t: 'duelx', id, gone: 1 }); return; }
  duelGo(c, p);
}
/** c's challenge to p is on: the two of them, a 1v1 */
function duelGo(c, p) {
  c.duel = null;
  if (p.duel && p.duel.to === c.id) p.duel = null;
  const padded = unpad(c) | unpad(p);
  if (padded) checkPads(p.room);
  log(`challenge: ${c.name} vs ${p.name} in server ${p.room.id}`);
  startMatch(p.room, '1v1', [{ p: c, team: 'blue' }, { p, team: 'red' }]);
}

function onMessage(p, text) {
  // at most 120 messages a second (the game sends ~16, plus a few per shot in a match);
  // anything past that is dropped
  const now = Date.now();
  if (now - p.rateT > 1000) { p.rateT = now; p.rateN = 0; }
  if (++p.rateN > 120) return;
  if (p.kicked) return;                    // (another game took its account: it's on its way out)
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  // (a Studio page: the Map Studio's messages, and the published maps', nothing a game sends)
  if (p.studio && !(typeof m.t === 'string' && (m.t.startsWith('sd_') || m.t === 'cmap'))) return;
  switch (m.t) {
    case 'hello':
      if (p.room || p.hello) return;
      p.hello = true;
      if (m.studio) { studioHello(p, m).catch(e => { log('studio hello: ' + e.message); p.conn.close(1011); }); break; }
      hello(p, m).catch(e => { log('hello: ' + e.message); if (!p.room && !p.conn.dead && !p.kicked) enter(p, pickRoom(0)); });
      break;
    case 'auth':     // logged in / out since: the account this game is now
      link(p, m.tok).then(() => { if (p.room) { toRoom(p.room, Object.assign({ t: 'me' }, info(p))); webInvDeliver(p); } }).catch(() => {});
      break;
    case 'me':       // new name, look or totals
      if (!p.room) return;
      p.want = p.acct && p.dn ? p.dn : cleanName(m.name); p.name = uniqueName(p.room, p.want, p);     // (logged in: their Display Name)
      p.colors = p.look || cleanColors(m.colors); p.wins = count(m.wins); p.kills = count(m.kills);
      if (DEVICES.includes(m.dev)) p.dev = m.dev;
      cleanBadges(p, m);
      toRoom(p.room, Object.assign({ t: 'me' }, info(p)));
      break;
    case 's':        // where you are: [x, y, z, vx, vy, vz, body yaw, pitch, flags, slot, look yaw], w = 0 lobby / 1 range / 2 match / 3 watching a match;
                     // ts: when, by your game's clock (ms), so the others can space your updates as they were sent
      if (!p.room || !Array.isArray(m.d) || m.d.length < 9 || m.d.length > 11 || !m.d.every(v => typeof v === 'number' && Math.abs(v) < 1e5)) return;
      p.d = m.d;
      // (a game from before ts (a tab still on the old build): when it got here, by this server's clock)
      p.ts = typeof m.ts === 'number' && Number.isFinite(m.ts) ? Math.round(m.ts) : Math.round(performance.now());
      p.dv = (p.dv || 0) + 1;                            // (new: the next snapshot carries it)
      p.rxl = m.l | 0; p.rxn = m.n | 0;                  // (how many bodies they've had, how often a script's moved them: a map's scripts)
      { const w = m.w === 1 || m.w === 2 || m.w === 3 || m.w === 4 ? m.w : 0; if (w !== p.w) { tellFriends(p.acct); p.lhp = MAX_HP; p.ldead = 0; p.mhp = 0; } p.w = w; }      // (lobby, range, match: friends see it. The lobby's health: full again)
      if (p.w !== 0 && unpad(p)) checkPads(p.room);      // left the lobby (or went to watch a match): off the pads
      if (p.w !== 0 && p.mm && !p.match) unqueue(p);      // (and off the PLAY queue)
      break;
    case 'pad': {    // stepped on a pad ({st, i}: station, pad) or off them all ({st: null})
      if (!p.room || p.match || p.room.ffa) return;          // (the FFA server's pads are off: ffa.js)
      const q = queueOf(p.room), i = m.i | 0;
      if (m.st) unqueue(p);                                  // (on a pad: not searching with PLAY any more)
      let changed = unpad(p);
      if (p.w === 0 && isStation(m.st) && i >= 0 && i < q[m.st].pads.length && q[m.st].pads[i].length < STATIONS[m.st][i]) {
        q[m.st].pads[i].push(p.id); changed = true;
      }
      if (changed) checkPads(p.room);
      else p.conn.send(padsMsg(p.room));       // that side is full: your game still gets the pads as they are
      break;
    }
    case 'pready': { // unfair teams: READY ({on: 1}) or not ({on: 0}), on the short side's pad
      if (!p.room || p.match) return;
      const now = Date.now();
      if (now - (p.preadyAt || 0) < 150) return;          // (each one goes to the whole server: no faster than a tap)
      p.preadyAt = now;
      const q = queueOf(p.room);
      for (const k in q) {
        const u = unfairSide(k, q[k]);
        if (u < 0 || !q[k].pads[u].includes(p.id)) continue;
        if (m.on) q[k].ready.add(p.id); else q[k].ready.delete(p.id);
        checkPads(p.room);
        break;
      }
      break;
    }
    case 'modemaps': {   // the Owner or an admin: which maps each mode votes on ({ m: { mode: [map ids] } }: game/modemaps.js)
      if (isStaff(p)) modeMapsSet(m.m, p.dn || p.name);
      break;
    }
    case 'vote': {   // map vote: 0 = Random, 1.. = the match's maps (mt.maps; null: the mode's default list, game/modemaps.js)
      const mt = p.match, i = m.i | 0;
      if (!mt || mt.phase !== 'vote' || i < 0 || i > 31) return;
      mt.votes.set(p.id, i);
      // everyone's voted: no waiting out the clock, it counts down the last 2 s (their calls, 2026-12-14: first the
      // map picked at once, then "wait like 2 seconds count down after every choose map"). A vote changed in them
      // doesn't start them again
      if (members(mt).every(x => mt.votes.has(x.p.id))) mt.endsAt = Math.min(mt.endsAt, Date.now() + PHASE_MS.voteAll);
      // who voted for what: [[id, choice], ...], and the time the vote has left (ms)
      toMatch(mt, { t: 'mvote', v: [...mt.votes], ms: Math.max(0, mt.endsAt - Date.now()) });
      break;
    }
    case 'mclock': { // a game back from being hidden (minimized, another tab): its match's phase and the time it has left
      const mt = p.match || p.spec;
      if (mt) p.conn.send({ t: 'mclock', p: mt.phase, r: mt.round, ms: Math.max(0, mt.endsAt - Date.now()) });
      break;
    }
    case 'ready':    // weapons picked (the round can start once everyone has)
    case 'load': {   // weapons changed
      const mt = p.match, me = mt && mt.players.get(p.id);
      if (!mt && p.room) { lobbyLoad(p, m.l); return; }      // (an admin's in the lobby)
      // (four; the Owner's or an admin's anything from none to nine: admin.js Equip Weapon, Delete Current Weapon)
      if (!me || me.gone || !Array.isArray(m.l) || (p.role ? m.l.length > 9 : m.l.length !== 4) || !m.l.every(x => weaponId(x))) return;
      me.l = m.l.slice();                                  // (for whoever starts watching later)
      toMatch(mt, { t: 'mload', id: p.id, l: m.l }, p);
      if (m.t === 'ready' && mt.phase === 'pick') {
        me.ready = true;
        if (members(mt).every(x => x.ready)) startRound(mt, PHASE_MS.first);
      }
      break;
    }
    case 'hit': {    // your hit on someone: {v: their id, n: damage, h: head, w: weapon, g: 'backstab'}
      const mt = p.match;
      if (!mt) { lobbyHit(p, m); return; }                 // (the lobby's own fights)
      if (mt.phase !== 'fight') return;
      const me = mt.players.get(p.id), v = mt.players.get(+m.v);
      if (!me || !v || me === v || me.gone || !v.alive || v.gone || (!mt.ffa && me.team === v.team)) return;
      if (!me.alive && now - me.diedAt > LATE_HIT_MS) return;
      if (v.p.god) return;                                 // (an admin's Invincibility: 'adm')
      if (v.shield && v.shield > now) return;              // (FFA: just back up, behind the shield)
      if (me.shield) ffaUnshield(mt, me);                  // (and one who shoots from behind theirs drops it)
      const n = p.ohko && +m.n > 0 ? Math.max(OHKO_DMG, v.hp) : Math.min(300, Math.max(0, +m.n || 0));      // (an admin's OHKO: 999)
      if (!(n > 0)) return;
      const w = weaponId(m.w), h = m.h ? 1 : 0, g = m.g === 'backstab' || m.g === 'direct' ? m.g : null;     // (direct: an RPG rocket right on them, a critical hit)
      v.hp = Math.max(0, Math.round((v.hp - n) * 100) / 100);
      (v.hitBy || (v.hitBy = new Set())).add(me);        // (FFA: an assist if someone else finishes them)
      toMatch(mt, { t: 'mdmg', v: v.p.id, a: p.id, n, hp: v.hp, h, w, g });
      if (v.hp <= 0) killed(mt, v, me, w, h, g);
      break;
    }
    case 'fx': {     // what the others should see you do
      const mt = p.match, me = mt && mt.players.get(p.id), fx = me && !me.gone && cleanFx(m);
      if (fx) toMatch(mt, Object.assign(fx, { t: 'fx', id: p.id }), p);
      else if (!mt && isStaff(p) && inLobby(p)) { const lf = cleanFx(m); if (lf) toLobby(p.room, Object.assign(lf, { t: 'fx', id: p.id }), p); }     // (an admin's weapons in the lobby)
      break;
    }
    case 'lup': if (p.ldead) { p.ldead = 0; p.lhp = MAX_HP; newBody(p, p); } break;      // up again after a death in the lobby
    // Respawn (the Esc menu's: game/gamemenu.js), in the lobby: you go down for everyone there, as a death in it (nobody's
    // kill: a = you), and get up again as after one ('lup')
    case 'lreset':
      if (!inLobby(p) || p.ldead) return;
      p.lhp = 0; p.ldead = now;
      toLobby(p.room, { t: 'lkill', v: p.id, a: p.id, w: '', h: 0, g: null });
      break;
    // Report (the Esc menu's): a player in your server, or something wrong with the game
    case 'report': reportIn(p, m).catch(e => { log('report: ' + e.message); p.conn.send({ t: 'rep', ok: false, error: 'That didn\'t send: try again in a moment.' }); }); break;
    case 'mleave': leaveMatch(p); if (p.room && p.room.ffa) p.ffaAuto = false; break;      // (an FFA server: to its lobby)
    case 'adm': {    // the Owner's or an admin's own switches kept here (admin.js AdminTools): k 'god' (Invincibility:
                     // no hurt to them), 'ohko' (their hits take everything); on: true or false
      if (p.role !== 'owner' && p.role !== 'admin') return;
      if (m.k === 'god') p.god = !!m.on;
      else if (m.k === 'ohko') p.ohko = !!m.on;
      break;
    }
    case 'spec': spec(p, +m.id); break;              // watch the match player {id} is in
    case 'unspec': unspec(p); if (p.room && p.room.ffa) p.ffaAuto = false; break;
    // FFA servers
    case 'ffa': ffaGo(p); break;                        // the PLAY menu's Free For All: into an FFA server
    case 'ffawatch':                                     // an FFA server's lobby: watch its match ({join: 1}: and join it)
      if (!p.room || !p.room.ffa || p.match) return;
      if (!ffaWatch(p, 0, !!m.join)) p.conn.send(ffaState(p.room));
      break;
    case 'ffajoin': if (p.room && p.room.ffa) ffaJoin(p); break;     // join the FFA match you're watching
    case 'respawn': {   // FFA: back up now (the Respawn button)
      const mt = p.match, me = mt && mt.players.get(p.id);
      if (!me || !mt.ffa || me.gone || me.alive || (mt.phase !== 'fight' && mt.phase !== 'countdown') || now - me.diedAt < FFA_MIN_DEAD_MS) return;
      ffaUp(mt, me, now);
      break;
    }
    case 'unshield': { const mt = p.match, me = mt && mt.players.get(p.id); if (me && me.shield) ffaUnshield(mt, me); break; }
    case 'take': {      // FFA: a drop you got to ({d: its id}): the first one there has it (a Heal pack only with health to fill)
      const mt = p.match, me = mt && mt.players.get(p.id), dr = mt && mt.drops && mt.drops.get(+m.d);
      if (!dr || !me || me.gone || !me.alive || mt.phase !== 'fight') return;
      if (Array.isArray(p.d) && Math.hypot(p.d[0] - dr.x, p.d[2] - dr.z) > 5) return;
      if (dr.k === 'heal' && me.hp >= FFA_HP) return;
      mt.drops.delete(dr.id);
      if (dr.k === 'heal') me.hp = Math.min(FFA_HP, Math.round((me.hp + FFA_HP * DROP_HEAL) * 100) / 100);
      toMatch(mt, { t: 'mtake', d: dr.id, id: p.id, hp: me.hp });
      break;
    }
    case 'eye': { p.eye = Math.max(0, +m.id | 0); const mt = p.match || p.spec; if (mt) mt.eyeDirty = true; break; }      // (FFA: who you look through)
    case 'duel': duelAsk(p, +m.id).catch(e => log('challenge: ' + e.message)); break;     // challenge player {id} to a 1v1
    case 'pinv': partyInvite(p, m).catch(e => log('party invite: ' + e.message)); break;     // invite {id} (this server) or {u} (a friend) to your party
    case 'pans': partyAnswer(p, +m.id, !!m.ok); break;     // answer {id}'s party invite (ok: yes)
    case 'pleave': partyLeave(p, 'left'); break;
    // (the Map Studio: the Owner and admins; a published map: anyone)
    case 'sd_list': if (isStaff(p)) sdList(p); break;
    case 'sd_open': if (isStaff(p)) sdOpen(p, m).catch(e => log('studio open: ' + e.message)); break;
    case 'sd_op': if (isStaff(p)) sdOps(p, m); break;
    case 'sd_cam': {
      const s = sdOf(p), now = Date.now();
      if (!s || !Array.isArray(m.c) || m.c.length !== 5 || !m.c.every(n => sdNum(n, -5000, 5000)) || now - (p.sdCamT || 0) < 40) return;
      p.sdCamT = now; s.members.get(p).cam = m.c;
      sdSend(s, { t: 'sd_cam', by: p.id, c: m.c }, p);
      break;
    }
    case 'sd_sel': {
      const s = sdOf(p);
      if (!s || !Array.isArray(m.s)) return;
      const sel = m.s.filter(x => typeof x === 'string' && SD_IID.test(x)).slice(0, 500);
      s.members.get(p).sel = sel;
      sdSend(s, { t: 'sd_sel', by: p.id, s: sel }, p);
      break;
    }
    case 'sd_close': sdClose(p); break;
    case 'sd_pub': if (isStaff(p)) sdPublish(p, m).catch(e => { log('publish: ' + e.message); p.conn.send({ t: 'sd_err', text: 'Couldn\'t publish: ' + e.message }); }); break;
    case 'sd_unpub': if (isStaff(p)) sdUnpublish(p, m).catch(e => log('unpublish: ' + e.message)); break;
    case 'sd_hist': if (isStaff(p)) sdHist(p, m).catch(e => log('map history: ' + e.message)); break;
    case 'sd_del': if (p.role === 'owner') sdDelete(p, m).catch(e => log('map delete: ' + e.message)); break;
    case 'sd_orig': sdOrig(p, m); break;
    case 'sd_origsnap': sdOrigSnap(p, m).catch(e => log('studio orig: ' + e.message)); break;     // (a game's own map as items, for the website's Original)     // (the open map put back to the game's own it was made from)
    case 'sd_export': sdExport(p, m); break;     // the open map put back to the game's own it was made from
    case 'sd_restore': {   // the open map put back to how it was at its history's entry m.i (sdRestore)
      const s = isStaff(p) && sdOf(p);
      if (s) sdRestore(s, m.i | 0, p.dn || p.name).then(err => { if (err && !p.conn.dead) p.conn.send({ t: 'sd_err', text: err }); }, e => log('map restore: ' + e.message));
      break;
    }
    case 'sd_chat': {   // Team Create's chat (their ask, 2026-12-17: Roblox Studio's): to everyone with that map open
      const s = sdOf(p);
      if (!s || now - (p.chatT || 0) < 400) return;
      const t = String(m.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 200);
      if (!t) return;
      p.chatT = now;
      const w = s.members.get(p);
      sdSend(s, { t: 'sd_chat', id: p.id, name: p.dn || p.name, c: w ? w.c : '#ffffff', text: t, at: now });
      break;
    }
    case 'sd_pic': if (isStaff(p)) mpicPut(p, m); break;
    case 'rx': rbMsg(p, m, text.length); break;            // (a map's scripts: game/rbx_game.js)
    case 'cmap': cmapSend(p, m.id).catch(e => log('map send: ' + e.message)); break;
    case 'pkick': case 'plead': {    // the leader: {id} out of the party, or the leader now
      const pt = p.party, t = pt && pt.lead === p ? pt.members.find(o => o.id === +m.id && o !== p) : null;
      if (!t) return;
      if (m.t === 'pkick') partyLeave(t, 'kicked');
      else { pt.lead = t; partyStop(pt); partyTell(pt); }
      break;
    }
    case 'dueln': duelAnswer(p, +m.id, !!m.ok); break;   // answer {id}'s challenge (ok: accept)
    case 'duelc': duelOut(p); break;                   // take your challenge back
    case 'mm':       // PLAY: search for a mode ({st}), or stop ({st: null}). In a party only its leader searches
      if (!p.room) return;
      if (m.st && p.party && p.party.lead !== p) { p.conn.send({ t: 'mm', st: null }); p.conn.send({ t: 'sys', text: 'Only your party\'s leader can search.' }); return; }
      if (m.st) mmJoin(p, m.st);
      else if (!unqueue(p)) p.conn.send({ t: 'mm', st: null });
      break;
    case 'pong': {   // the answer to a ping: the time it took is this game's ping
      const k = +m.k, rtt = now - k;
      if (k > 0 && rtt >= 0 && rtt < 20000) p.ping = p.ping ? Math.round(p.ping * 0.6 + rtt * 0.4) : rtt;
      break;
    }
    case 'chat': {
      if (!p.room || now - p.chatT < 400) return;
      const t = String(m.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 150);
      if (!t) return;
      p.chatT = now;
      (p.said || (p.said = [])).push([now, t]);              // (their last lines: a report about them carries them)
      if (p.said.length > REPORT_SAID) p.said.shift();
      toRoom(p.room, { t: 'chat', id: p.id, name: p.name, text: t });
      if (p.rb && !p.rb.who.get(p).see) rbTell(p.rb, { k: 'chat', i: p.id, text: t });      // (Player.Chatted)
      break;
    }
    case 'list':
      p.conn.send({ t: 'list', max: MAX_PLAYERS, rooms: [...rooms.values()].filter(r => !r.ps && !r.ffa).map(r => ({ id: r.id, n: r.players.size })) });
      break;
    case 'fjoin':    // join a friend ({u}: their name) where they are
    case 'psjoin': { // a private server ({code}: its link, {own}: its owner's name)
      if (!p.room || p.match || p.moving) return;
      p.moving = true;
      (m.t === 'fjoin' ? friendRoom(p, m.u) : psRoom(p, m)).then(r => {
        if (!r || p.conn.dead || p.match || p.kicked) return;
        if (r === p.room) sys(p, 'You\'re already in that server.');
        else { leave(p); enter(p, r); }
      }).catch(e => log('move: ' + e.message)).then(() => { p.moving = false; });
      break;
    }
    case 'psback': { // back to the private server a match from the PLAY queue took them out of
      const was = p.psBack;
      p.psBack = null;
      if (!was || !p.room || p.room.ps || p.match || p.moving) return;
      if (rooms.get(was.id) === was) {
        if (was.players.size < MAX_PLAYERS) { leave(p); enter(p, was); } else sys(p, 'Your private server is full now.');
        return;
      }
      if (was.ps !== p.acct || !p.uname) return;     // (it closed when everyone left: only its owner opens it again)
      p.moving = true;
      psRoom(p, { own: p.uname }).then(r => { if (r && !p.conn.dead && !p.match && !p.kicked && r !== p.room && !p.room.ps) { leave(p); enter(p, r); } })
        .catch(e => log('psback: ' + e.message)).then(() => { p.moving = false; });
      break;
    }
    case 'pub':      // out of the private server (or an FFA server), into a public one
      if (!p.room || !(p.room.ps || p.room.ffa) || (p.match && !p.room.ffa) || p.moving) return;
      leave(p); enter(p, pickRoom(0));
      break;
    case 'join': {  // move to another server from the list
      const r = rooms.get(+m.room);
      if (!p.room || !r || r === p.room || r.ps || r.ffa || p.match) return;
      if (r.players.size >= MAX_PLAYERS) { p.conn.send({ t: 'sys', text: `Server ${r.id} is full.` }); return; }
      leave(p); enter(p, r);
      break;
    }
  }
}

/* Everyone's new state, to everyone in the same room: [id, w, ts, ...d]. Only what changed since the
   last one (each game sends 20 a second; these go out 30 a second, so none waits long and none is
   lost between two of them, as one was at 15 against 15), and once a second anyway, for whoever just
   came (a hidden tab sends nothing). The games space them by ts (net.js snap). */
setInterval(() => {
  const now = Date.now();
  try { rbStep(now); } catch (e) { log('scripts: ' + e.message); }
  for (const room of rooms.values()) {
    if (room.players.size < 2) continue;
    const list = [];
    for (const o of room.players.values()) {
      if (!o.d || (o.dv === o.sv && now - (o.snapAt || 0) < 1000)) continue;
      o.sv = o.dv; o.snapAt = now;
      list.push([o.id, o.w, o.ts || 0, ...o.d]);
    }
    if (list.length) toRoom(room, { t: 'snap', p: list });
  }
}, TICK_MS);
// pads that have counted down, match clocks, challenges nobody answered
setInterval(() => {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    try {
      if (room.queue) for (const k in room.queue) if (room.queue[k].startAt && now >= room.queue[k].startAt) launch(room, k);
      if (room.matches) for (const mt of [...room.matches]) stepMatch(mt, now);
      if (room.ffa) ffaRoomStep(room, now);
      for (const o of room.players.values()) {
        if (!o.duel || now < o.duel.until) continue;
        const t = room.players.get(o.duel.to);
        o.conn.send({ t: 'duels', id: o.duel.to, st: 'late' });
        if (t) t.conn.send({ t: 'duelx', id: o.id });
        o.duel = null;
      }
    } catch (e) { log(`server ${room.id}: ${e.message}`); }
  }
}, 100);
// pings: every 2 s each game is asked to answer ('pong': its ping is the time that took); the room's
// pings go with it (the Tab board shows them)
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) toRoom(room, { t: 'ping', k: now, l: [...room.players.values()].map(o => [o.id, o.ping | 0]) });
}, 2000);
// keep links alive through proxies / tunnels, and drop the ones that went silent
setInterval(() => {
  const now = Date.now();
  for (const c of conns) { if (now - c.seen > 60000) c.close(1001); else c.frame(9, Buffer.alloc(0)); }
}, 20000);

// ------------------------------------------------------------------ accounts (kept by this server)
/* Sign up / log in from the game (game/account.js): the same account and save on any computer or
   browser, and "Keep me logged in" is a login token the browser keeps (never the password). An
   account is its User ID, Username and Display Name (as Roblox's: see DN_DAYS), a salted PBKDF2 hash
   of its password, its save (the game's Settings.data: look, loadout, cubes, what it owns...) and
   what it bought with real money.
   Kept in an Upstash Redis database when this server is given one (env UPSTASH_REDIS_REST_URL and
   UPSTASH_REDIS_REST_TOKEN): Render wipes its own disk on every restart and update. Without one it
   uses data/accounts.json next to this file (Play Online.bat; Publish.bat never uploads it), and
   on Render accounts stay off: the games keep them in the browser, as before. */
const ACC_ITER = 120000;              // PBKDF2-SHA256 rounds (as account.js's own)
const SESSION_DAYS = 180;             // "Keep me logged in" lasts this long without playing
const MAX_SAVE = 48 * 1024;           // bytes of save (the game's is a few KB)

/** a small https request with a JSON answer (nothing to install: no fetch on older Node) */
function httpsJson(url, opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), body = opts.body || null;
    const req = https.request({ hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, method: opts.method || 'POST', timeout: 10000,
      headers: Object.assign(body ? { 'Content-Length': Buffer.byteLength(body) } : {}, opts.headers || {}) }, res => {
      const parts = [];
      res.on('data', d => parts.push(d));
      res.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); let json = null; try { json = JSON.parse(text); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json, text }); });
    });
    req.on('timeout', () => req.destroy(new Error('timed out')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
/* Render's two Upstash settings, read the way people paste them: quotes, spaces or a line break around
   a value; the whole line (UPSTASH_REDIS_REST_URL="https://..."), or both lines in one box; "Bearer "
   before the token; the address without https://; the redis:// (TCP) address in place of the REST
   one; or the two the wrong way round. Each is taken as it was meant. null: not set */
function upstashSettings() {
  const raw = { url: String(process.env.UPSTASH_REDIS_REST_URL || ''), tok: String(process.env.UPSTASH_REDIS_REST_TOKEN || '') };
  if (!raw.url.trim() || !raw.tok.trim()) return null;
  const all = raw.url + '\n' + raw.tok;
  const named = k => { const m = new RegExp(k + '\\s*[=:]\\s*["\'`]?([^"\'`\\s]+)', 'i').exec(all); return m ? m[1] : ''; };
  const bare = v => v.trim().replace(/^export\s+/i, '').replace(/^(["'`])([\s\S]*)\1$/, '$2').trim();
  let url = named('UPSTASH_REDIS_REST_URL') || bare(raw.url), tok = named('UPSTASH_REDIS_REST_TOKEN') || bare(raw.tok);
  const isAddr = v => /^(https?|rediss?):\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(:\d+)?\/?$/.test(v);
  if (!isAddr(url) && isAddr(tok)) [url, tok] = [tok, url];
  url = url.replace(/\s+/g, ''); tok = tok.replace(/^Bearer\s+/i, '').replace(/\s+/g, '');
  const tcp = /^rediss?:\/\/(?:[^@/]*@)?([^:/?#]+)(?::(\d+))?/i.exec(url);       // (its REST address is the same host, https)
  if (tcp) url = 'https://' + tcp[1] + (tcp[2] && tcp[2] !== '6379' && tcp[2] !== '6380' ? ':' + tcp[2] : '');
  else if (!/^https?:\/\//i.test(url) && isAddr(url)) url = 'https://' + url;
  return { url, tok };
}
/** why the database isn't answering, as /api/hello says it (nothing secret in it) and what to do */
const DB_WHY = {
  token: 'Upstash refused the token. In Upstash: the database, Connect, the REST tab: copy UPSTASH_REDIS_REST_TOKEN with its copy button (the standard token, not the read-only one or the TCP password), paste it into Render, Save and deploy.',
  readonly: 'That is the read-only token: it can\'t save. Use the standard UPSTASH_REDIS_REST_TOKEN (Read-Only Token switched off in Upstash).',
  url: 'UPSTASH_REDIS_REST_URL is not the database\'s REST address (https://<name>.upstash.io): copy it again from Upstash\'s REST tab.',
  limit: 'The database\'s plan limit is used up (Upstash: the database\'s Usage).',
  net: 'Upstash didn\'t answer (a network problem: usually brief).',
  other: 'Upstash answered with the error above.'
};
function dbWhy(msg, status) {
  const s = String(msg || '');
  if (status === 401 || /WRONGPASS|unauthori[sz]ed|auth token/i.test(s)) return 'token';
  if (/NOPERM|read.?only/i.test(s)) return 'readonly';
  if (/limit exceeded|max (daily |monthly )?requests? limit|quota/i.test(s)) return 'limit';
  if (status === 404 || status === 405 || /ENOTFOUND|EAI_AGAIN|getaddrinfo|Invalid URL|REST URL|certificate|altnames|self.signed/i.test(s)) return 'url';
  if (/timed out|ECONN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|socket hang up|EPIPE/i.test(s)) return 'net';
  return 'other';
}
const Store = (() => {
  const up = upstashSettings();
  if (up) {
    const { url, tok } = up;
    // ok: the database's last answer was fine (null: not asked yet); why: what went wrong (DB_WHY).
    // /api/hello says both, and the log says it at the start, so a wrong address or token shows at once
    const S = { kind: 'Upstash Redis', on: true, ok: null, why: null, checkedAt: 0, flush() {} };
    const fail = (msg, status) => { S.ok = false; S.why = dbWhy(msg, status); throw new Error('database: ' + msg); };
    const cmd = async args => {
      let r;
      try {
        if (!/^https:\/\//i.test(url)) throw new Error('UPSTASH_REDIS_REST_URL must be the https:// REST URL');
        r = await httpsJson(url, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
      } catch (e) { fail(e.message); }
      if (!r.json || r.json.error) fail((r.json && r.json.error) || 'HTTP ' + r.status, r.status);
      S.ok = true; S.why = null;
      return r.json.result;
    };
    S.get = async k => { const v = await cmd(['GET', k]); return v ? JSON.parse(v) : null; };
    S.set = (k, v, sec) => cmd(sec ? ['SET', k, JSON.stringify(v), 'EX', String(sec)] : ['SET', k, JSON.stringify(v)]);
    /** set only if it isn't there yet: true = it was set (two sign-ups for one name: one gets it) */
    S.add = async (k, v) => (await cmd(['SET', k, JSON.stringify(v), 'NX'])) === 'OK';
    S.incr = async k => +(await cmd(['INCR', k]));
    S.del = k => cmd(['DEL', k]);
    // sorted sets, for the player search (members compared byte by byte; all ASCII here)
    S.zadd = (k, list) => (list.length ? cmd(['ZADD', k].concat(...list.map(s => ['0', s]))) : null);
    S.zrem = (k, s) => cmd(['ZREM', k, s]);
    S.zpre = async (k, pre, n) => (await cmd(['ZRANGEBYLEX', k, '[' + pre, '[' + pre + 'ÿ', 'LIMIT', '0', String(n)])) || [];
    /** every account (for the search's index, once): fn(account) for each */
    S.eachAccount = async fn => {
      let cur = '0';
      do {
        const r = await cmd(['SCAN', cur, 'MATCH', 'acct:*', 'COUNT', '300']);
        cur = String(r[0]);
        const keys = r[1] || [];
        if (keys.length) for (const v of (await cmd(['MGET'].concat(keys))) || []) { try { const a = v && JSON.parse(v); if (a && a.key) await fn(a); } catch (e) { /* skip it */ } }
      } while (cur !== '0');
    };
    /** can it read and write? (a write: the read-only token reads, but can't save anything) */
    S.check = () => { S.checkedAt = Date.now(); return cmd(['SET', 'check', String(Date.now()), 'EX', '600']); };
    return S;
  }
  const file = process.env.ACCOUNTS_FILE || path.join(ROOT, 'data', 'accounts.json');      // (ACCOUNTS_FILE: a test's own)
  let db = {}, timer = null;
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { db = {}; }
  const flush = () => {
    clearTimeout(timer); timer = null;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(db)); fs.renameSync(file + '.tmp', file); }
    catch (e) { log('accounts file: ' + e.message); }
  };
  const later = () => { if (!timer) timer = setTimeout(flush, 1000); };
  return { kind: 'file ' + (process.env.ACCOUNTS_FILE ? file : 'data/accounts.json'), on: !process.env.RENDER, ok: true,
    get: async k => { const e = db[k]; if (!e) return null; if (e.x && e.x < Date.now()) { delete db[k]; later(); return null; } return JSON.parse(JSON.stringify(e.v)); },
    set: async (k, v, sec) => { db[k] = { v: JSON.parse(JSON.stringify(v)), x: sec ? Date.now() + sec * 1000 : 0 }; later(); },
    add: async (k, v) => { const e = db[k]; if (e && !(e.x && e.x < Date.now())) return false; db[k] = { v: JSON.parse(JSON.stringify(v)), x: 0 }; later(); return true; },
    incr: async k => { const n = ((db[k] && +db[k].v) || 0) + 1; db[k] = { v: n, x: 0 }; later(); return n; },
    del: async k => { delete db[k]; later(); }, flush,
    // sorted sets (the player search): a sorted list
    zadd: async (k, list) => { const l = zl(k); for (const s of list) { const i = zpos(l, s); if (l[i] !== s) { l.splice(i, 0, s); later(); } } },
    zrem: async (k, s) => { const l = zl(k), i = zpos(l, s); if (l[i] === s) { l.splice(i, 1); later(); } },
    zpre: async (k, pre, n) => { const l = zl(k), out = []; for (let i = zpos(l, pre); i < l.length && out.length < n && l[i].startsWith(pre); i++) out.push(l[i]); return out; },
    eachAccount: async fn => { for (const k of Object.keys(db)) if (k.startsWith('acct:') && db[k] && db[k].v && db[k].v.key) await fn(db[k].v); } };
  function zl(k) { const e = db[k]; return e && Array.isArray(e.v) ? e.v : (db[k] = { v: [], x: 0 }).v; }
  function zpos(l, s) { let lo = 0, hi = l.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (l[mid] < s) lo = mid + 1; else hi = mid; } return lo; }
})();
// (one server: what was read or written is kept here too, so a save is one database write)
const accCache = new Map(), sessCache = new Map(), loading = new Map();
function remember(map, k, v) { map.delete(k); map.set(k, v); if (map.size > 2000) map.delete(map.keys().next().value); }
/** an account by its key (its username, lowercased), or null. (Asked twice at once: one read, one copy) */
function getAccount(key) {
  if (accCache.has(key)) return Promise.resolve(accCache.get(key));
  if (!loading.has(key)) loading.set(key, (async () => {
    try {
      const a = await Store.get('acct:' + key);
      if (a && !a.id) await giveId(a);          // (kept here once it has one: giveId)
      else if (a) remember(accCache, key, a);
      if (a) indexAccount(a);
      return a;
    } finally { loading.delete(key); }
  })());
  return loading.get(key);
}
/* Like Roblox, an account has three names (their ask, 2026-12-09):
     User ID       a number (1, 2, 3...: the order accounts were made), never changed or reused
     Username      a.name: unique, how you log in and how friends find you (@name); never changes
     Display Name  a.dn: what everyone sees in the game (name tag, chat, player list); not unique,
                   changed in Settings, once every DN_DAYS days. Until then: the username
   (key, the username lowercased, is how the database and friends lists keep an account.) */
const DN_DAYS = 7;
const shownName = a => a.dn || a.name;
/** the rules for a display name (account.js checkDisplayName): an error, or null */
function badDisplayName(n) {
  if (!n || n.length < 3 || n.length > 20) return 'Display names must be 3 to 20 characters.';
  if (!/^[A-Za-z0-9_ ]+$/.test(n)) return 'Display names can only have letters, numbers, _ and spaces.';
  if (/^ | $| {2}/.test(n)) return 'No spaces at the start or end of a display name, or two in a row.';
  if (!/[A-Za-z0-9]/.test(n)) return 'A display name needs a letter or a number.';
  return null;
}
/* The player search (their ask, 2026-12-09: Roblox's search bar, for players' names): two sorted
   indexes, ix:name (usernames, lowercased) and ix:dn (display names, lowercased, then \x01 and the
   username), searched by how a name starts. Kept as accounts are made, read and renamed; the ones
   from before are all added once (indexAll: Upstash notes it did that in ix:built) */
const IX_V = 1, indexed = new Set();
/** this account in the search (oldDn: its display name before a change, which goes) */
async function indexAccount(a, oldDn) {
  if (!a || !a.key || (indexed.has(a.key) && oldDn === undefined)) return;
  try {
    const dn = shownName(a).toLowerCase();
    if (oldDn !== undefined && String(oldDn).toLowerCase() !== dn) await Store.zrem('ix:dn', String(oldDn).toLowerCase() + '\u0001' + a.key);
    await Store.zadd('ix:name', [a.key]);
    await Store.zadd('ix:dn', [dn + '\u0001' + a.key]);
    indexed.add(a.key);
  } catch (e) { /* the database didn't answer: the next read tries again */ }
}
async function indexAll() {
  if (!Store.on || !Store.eachAccount) return;
  try {
    if (Store.kind === 'Upstash Redis' && (await Store.get('ix:built')) === IX_V) return;
    const names = [], dns = [];
    await Store.eachAccount(async a => { names.push(a.key); dns.push(shownName(a).toLowerCase() + '\u0001' + a.key); });
    for (let i = 0; i < names.length; i += 200) { await Store.zadd('ix:name', names.slice(i, i + 200)); await Store.zadd('ix:dn', dns.slice(i, i + 200)); }
    if (Store.kind === 'Upstash Redis') await Store.set('ix:built', IX_V);
    log(`player search: ${names.length} accounts in it`);
  } catch (e) { log('player search index: ' + e.message); }
}
/** the next User ID, kept for this account (uid:<id> finds the account from it) */
async function newUserId(key) {
  const id = await Store.incr('uid:next');
  await Store.set('uid:' + id, { k: key });
  return id;
}
/** an account from before User IDs gets its own the first time it's read. Not written (the database
    didn't answer): none yet, and this server's copy goes, so the next read tries again */
async function giveId(a) {
  try { a.id = await newUserId(a.key); await putAccount(a); log(`${a.name} got User ID ${a.id}`); }
  catch (e) { delete a.id; if (accCache.get(a.key) === a) accCache.delete(a.key); }
}
/** an account by its User ID, or null */
async function byId(id) {
  const n = Math.floor(+id);
  if (!(n > 0) || n > 1e12) return null;
  const e = await Store.get('uid:' + n);
  const a = e && e.k ? await getAccount(e.k) : null;
  return a && a.id === n ? a : null;
}
/** who you are, for the game: Username, User ID and Display Name; dnNext: when the display name can
    be changed again (0: now); role: 'owner', 'admin' or null (roleOf) */
const whoOf = a => ({ name: a.name, id: a.id || null, dn: shownName(a), dnNext: a.dnAt ? a.dnAt + DN_DAYS * 86400000 : 0, role: roleOf(a), look: a.look || null });
async function putAccount(a) {
  remember(accCache, a.key, a);
  // not written (the database didn't answer): this server's copy goes too, so the next read is the
  // database's. (The handlers change the kept copy itself; kept, a change the player was told had
  // failed would still be read, and a payment Stripe sends again would be skipped as already in)
  try { await Store.set('acct:' + a.key, a); } catch (e) { if (accCache.get(a.key) === a) accCache.delete(a.key); throw e; }
}
const tokenId = t => crypto.createHash('sha256').update(t).digest('hex');      // (the database keeps no usable token)
const isToken = t => typeof t === 'string' && /^[0-9a-f]{48}$/.test(t);
async function sessionAccount(token) {
  if (!isToken(token)) return null;
  const id = tokenId(token);
  let key = sessCache.get(id);
  if (key === undefined) { const s = await Store.get('sess:' + id); key = (s && s.key) || null; remember(sessCache, id, key); }
  return key ? getAccount(key) : null;
}
async function newSession(a) {
  const token = crypto.randomBytes(24).toString('hex'), id = tokenId(token);
  await Store.set('sess:' + id, { key: a.key, at: Date.now() }, SESSION_DAYS * 86400);
  remember(sessCache, id, a.key);
  return token;
}
/** the game's rules (account.js checkName / checkPassword): an error, or null */
function badName(n) {
  if (!n || n.length < 3 || n.length > 20) return 'Usernames must be 3 to 20 characters.';
  if (!/^[A-Za-z0-9_]+$/.test(n)) return 'Only letters, numbers and _ are allowed.';
  if (n[0] === '_' || n[n.length - 1] === '_') return 'Usernames can\'t start or end with _.';
  if ((n.match(/_/g) || []).length > 1) return 'Usernames can have at most one _.';
  return null;
}
function badPass(p, name) {
  if (!p || p.length < 8) return 'Passwords must be at least 8 characters.';
  if (p.length > 200) return 'That password is too long.';
  if (name && p.toLowerCase() === name.toLowerCase()) return 'Your password can\'t be your username.';
  if (/^(.)\1+$/.test(p)) return 'That password is too easy to guess.';
  return null;
}
const hashPass = (pass, salt) => new Promise((res, rej) => crypto.pbkdf2(String(pass), Buffer.from(salt, 'hex'), ACC_ITER, 32, 'sha256', (e, k) => (e ? rej(e) : res(k.toString('hex')))));
/** what the account bought that its games add to their save (cubes, the Pass), and its Credit (cr, in cents) */
// (inf: the Owner's, which has no end: their ask, 2026-12-14. Their games show ∞; spend takes nothing from it)
const paidOf = a => ({ cubes: (a.paid && a.paid.cubes) || 0, prem: !!(a.paid && a.paid.prem), cr: creditOf(a), inf: roleOf(a) === 'owner' ? 1 : 0 });
/** too many tries from one place (sign-ups, wrong passwords): true = no */
const tries = new Map();
function limited(ip, kind, max, ms) {
  const k = ip + '|' + kind, now = Date.now(), list = (tries.get(k) || []).filter(t => now - t < ms);
  const over = list.length >= max;
  if (!over) list.push(now);
  tries.set(k, list);
  return over;
}
setInterval(() => { const now = Date.now(); for (const [k, l] of tries) if (!l.length || now - l[l.length - 1] > 3600000) tries.delete(k); }, 600000);
/* Who is asking, for the limits above. On Render, Cloudflare is in front and puts the caller's own
   address in CF-Connecting-IP (a caller can't set it: Cloudflare overwrites it). There, X-Forwarded-For
   is "<caller>, <a Cloudflare server>": its last address is shared by everyone who comes through that
   Cloudflare server, so limits counted on it would be a whole region's at once (the 9th sign-up in an
   hour from anyone near you refused). Anywhere else (Play Online.bat): the last address added. */
const clientIp = req => String((process.env.RENDER && (req.headers['cf-connecting-ip'] || req.headers['true-client-ip']))
  || String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '?').trim();

// ------------------------------------------------------------------ real money (Stripe)
/* The shop's cube packs and the Premium Pass are bought with real dollars: at once with the account's
   Credit (below), or one at a time on Stripe Checkout (Stripe's own payment page) where Credit is off.
   Off until this server has STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (and keeps accounts): see
   the reply that came with this. A payment is added to the account when Stripe calls
   /stripe/webhook (signed with the webhook secret, so nobody else can), never on the game's word.
   The games pick it up by themselves (account.js). Keep in step with game/menus.js STORE_DEFAULT.
   Cubes cost what Rivals' keys do in their video (their ask, 2026-12-09; 1 cube = 1 key, the Robux
   price in dollars): 10 for $0.59 up to 1,100 for $37.49 (tag: how many more a dollar than the 10).
   Rivals' 90-key bundle comes once its extras (Wrap Boxes, a charm) are in the game. The packs from
   before aren't sold any more, but a payment for one that's already under way still gets its cubes
   (the webhook finds it here: a pack's id is never used again for another number of cubes) */
const PRODUCTS = [
  { id: 'cubes10', name: '10 Cubes', cubes: 10, usd: 0.59 },
  { id: 'cubes40', name: '40 Cubes', cubes: 40, usd: 1.99, tag: '+19%' },
  { id: 'cubes450', name: '450 Cubes', cubes: 450, usd: 16.49, tag: '+61%' },
  { id: 'cubes1100', name: '1,100 Cubes', cubes: 1100, usd: 37.49, tag: 'Best value' },
  { id: 'pass', name: 'Premium Pass (Season 1)', pass: true, usd: 4.99 },
  { id: 'cubes15', name: '15 Cubes', cubes: 15, usd: 0.99, old: true },
  { id: 'cubes80', name: '80 Cubes', cubes: 80, usd: 4.99, old: true },
  { id: 'cubes170', name: '170 Cubes', cubes: 170, usd: 9.99, old: true },
  { id: 'cubes360', name: '360 Cubes', cubes: 360, usd: 19.99, old: true },
  { id: 'cubes220', name: '220 Cubes', cubes: 220, usd: 4.99, old: true },
  { id: 'cubes480', name: '480 Cubes', cubes: 480, usd: 9.99, old: true },
  { id: 'cubes1000', name: '1,000 Cubes', cubes: 1000, usd: 19.99, old: true }
];
/* Credit (their ask, 2026-12-09: "make the money system work like roblox like u save money in the
   account and can use it fast in game like when purchase with robux but with money ... use real
   money to pay"). Roblox keeps Credit on an account (a gift card's dollars) and spends it on Robux or
   Premium in a click. Here it's dollars on the account (a.wal.c, in cents), added with real money on
   Stripe's page (CREDIT_ADD amounts; the webhook adds them, never the game's word) and spent at once
   on PRODUCTS ('spend': no payment page and no card, and no Stripe fee on each small pack). Like
   Roblox's it stays in the game: it can't be cashed out, sent to another account or turned back
   into money, and it doesn't run out. At most CREDIT_MAX on an account. A top-up that's refunded or
   disputed takes its Credit back off (it can go below 0: nothing is bought until it's back up), and
   a dispute that's won puts it back. Stripe lists credit kept by the seller under "Nonfiat currency
   and stored value" (allowed after their review, maybe with limits): CREDIT=off in the environment
   turns it off, and the packs go back to one at a time on Stripe's page */
const CREDIT_ADD = [500, 1000, 2500, 5000], CREDIT_MAX = 20000, CREDIT_TX = 40, PI_DAYS = 800;
const payOn = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && Store.on);
const creditOn = () => Store.on && process.env.CREDIT !== 'off';
const usd = c => (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(2);
const storeInfo = () => ({ on: payOn(), credit: creditOn(), add: CREDIT_ADD, max: CREDIT_MAX,
  items: PRODUCTS.filter(p => !p.old).map(p => ({ id: p.id, cubes: p.cubes || 0, pass: !!p.pass, usd: p.usd, tag: p.tag || '' })) });
/** an account's Credit, in cents */
const creditOf = a => Math.round((a && a.wal && +a.wal.c) || 0);
function walletOf(a) {
  if (!a.wal || typeof a.wal !== 'object') a.wal = { c: 0, tx: [] };
  if (!Array.isArray(a.wal.tx)) a.wal.tx = [];
  return a.wal;
}
/** Credit on (n > 0) or off the account, with a line in its history. what: a PRODUCTS id (bought),
    'add' (paid for), 'back' (taken back: refunded or disputed), 'undo' (put back: a dispute won) */
function walletAdd(a, n, what) {
  const w = walletOf(a);
  w.c = Math.round((+w.c || 0) + n);
  w.tx.unshift({ at: Date.now(), n, w: what });
  if (w.tx.length > CREDIT_TX) w.tx.length = CREDIT_TX;
}
/** the website's Account page: the Credit, its last 20 lines, and what can be added */
const TX_WHAT = { add: 'Added Credit', back: 'Taken back: refunded or disputed', undo: 'Put back: a dispute won', gift: 'A gift from the Owner' };
const walletInfo = a => ({ credit: creditOf(a), inf: roleOf(a) === 'owner', creditOn: creditOn(), payOn: payOn(), add: CREDIT_ADD, max: CREDIT_MAX,
  tx: ((a.wal && Array.isArray(a.wal.tx) && a.wal.tx) || []).slice(0, 20).map(t => ({ at: t.at, n: t.n, what: TX_WHAT[t.w] || ((PRODUCTS.find(p => p.id === t.w) || {}).name || 'A purchase') })) });
/** what one of PRODUCTS gives: its cubes (the games add them: account.js applyPaid), or the Pass */
function give(a, it) {
  a.paid = a.paid || { cubes: 0, prem: false, ids: [] };
  if (it.cubes) a.paid.cubes = (a.paid.cubes || 0) + it.cubes;
  if (it.pass) a.paid.prem = true;
}
const publicUrl = req => String(process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL
  || ((String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https' ? 'https' : 'http') + '://' + req.headers.host)).replace(/\/+$/, '');
function stripeApi(pathname, form) {
  return httpsJson('https://api.stripe.com/v1/' + pathname, { body: new URLSearchParams(form).toString(),
    headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' } });
}
/** a paid checkout: the cubes / the Pass / the Credit go on its account (once, however often Stripe says it) */
async function credit(s) {
  const md = s.metadata || {}, add = Math.round(+md.add || 0), it = add ? null : PRODUCTS.find(x => x.id === md.item);
  const a = md.account ? await getAccount(String(md.account)) : null;
  if (!a || !(it || CREDIT_ADD.includes(add))) { log(`payment ${s.id}: no account or item (${md.account}, ${md.item || md.add})`); return; }
  a.paid = a.paid || { cubes: 0, prem: false, ids: [] };
  if (!Array.isArray(a.paid.ids)) a.paid.ids = [];
  if (a.paid.ids.includes(s.id)) return;
  // (Credit: what was paid, which is what the page was made for)
  const c = add ? Math.min(add, s.currency === 'usd' ? Math.round(+s.amount_total || 0) : 0) : 0;
  if (add && !(c > 0)) { log(`payment ${s.id}: Credit for ${a.name}, but nothing paid in dollars`); return; }
  a.paid.ids.push(s.id);
  if (a.paid.ids.length > 300) a.paid.ids.shift();
  if (add) walletAdd(a, c, 'add');
  else give(a, it);
  await putAccount(a);
  // (which account a top-up went to, for a refund or a dispute of it later: creditBack)
  if (add && typeof s.payment_intent === 'string') {
    await Store.set('pi:' + s.payment_intent, { k: a.key, c, ref: 0, dis: 0 }, PI_DAYS * 86400).catch(e => log(`credit: ${s.payment_intent} not noted (${e.message}): a refund of it won't take its Credit back`));
  }
  log(add ? `credit: ${a.name} added ${usd(c)} (${usd(creditOf(a))} now)` : `payment: ${a.name} bought ${it.id} (${(s.amount_total || 0) / 100} ${s.currency || ''})`);
}
/** a top-up refunded (from Stripe's dashboard) or disputed (by the card's bank): that much of its
    Credit comes back off the account (below 0 if it was spent already); a dispute that's won puts it
    back. o: the Charge (refund) or the Dispute. The account notes how much of each top-up it gave
    back (wal.bk), so the same news twice changes nothing */
async function creditBack(o, kind) {
  const pi = typeof o.payment_intent === 'string' ? o.payment_intent : null;
  const r = pi ? await Store.get('pi:' + pi) : null;
  if (!r || !r.k) return;                          // (not a top-up: a pack or the Pass bought on Stripe's page)
  if (kind === 'refund') r.ref = Math.max(r.ref | 0, Math.round(+o.amount_refunded || 0));
  else if (r.won || o.status === 'won' || o.status === 'warning_closed') { r.won = true; r.dis = 0; }
  else r.dis = Math.round(+o.amount || 0);
  await Store.set('pi:' + pi, r, PI_DAYS * 86400);
  const a = await getAccount(r.k);
  if (!a) return;
  const w = walletOf(a), bk = w.bk && typeof w.bk === 'object' ? w.bk : (w.bk = {});
  const back = Math.min(r.c, Math.max(r.ref | 0, r.dis | 0)), n = back - (bk[pi] | 0);
  if (!n) return;
  walletAdd(a, -n, n > 0 ? 'back' : 'undo');
  if (back) bk[pi] = back; else delete bk[pi];
  await putAccount(a);
  log(`credit: ${a.name}: ${usd(Math.abs(n))} ${n > 0 ? 'taken back (' + (kind === 'refund' ? 'refunded' : 'disputed') + ')' : 'put back (dispute won)'}, ${usd(creditOf(a))} now`);
}
async function stripeWebhook(req, res) {
  const raw = await readBody(req, 512 * 1024), secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!raw || !secret) { res.writeHead(400); res.end(); return; }
  let t = 0; const sigs = [];
  for (const kv of String(req.headers['stripe-signature'] || '').split(',')) { const i = kv.indexOf('='), k = kv.slice(0, i), v = kv.slice(i + 1); if (k === 't') t = +v; else if (k === 'v1' && v) sigs.push(v); }
  const want = crypto.createHmac('sha256', secret).update(t + '.' + raw.toString('utf8')).digest('hex');
  const ok = t && Math.abs(Date.now() / 1000 - t) < 300 && sigs.some(v => v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want)));
  if (!ok) { res.writeHead(400); res.end('bad signature'); return; }
  let ev = null;
  try { ev = JSON.parse(raw.toString('utf8')); } catch (e) { /* bad body */ }
  const s = ev && ev.data && ev.data.object;
  if (s && (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') && s.payment_status === 'paid') await credit(s);
  else if (s && ev.type === 'charge.refunded') await creditBack(s, 'refund');
  else if (s && /^charge\.dispute\.(created|updated|closed)$/.test(ev.type)) await creditBack(s, 'dispute');
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ok');
}
/** where Stripe's page sends you back: a thank-you (the game, still open in its own tab, gets it by itself) */
function paidPage(req, res) {
  const q = new URL(req.url, 'http://x').searchParams, ok = q.get('ok') === '1', cr = q.get('credit') === '1';
  const body = Buffer.from(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Web Rivals</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#12151d;color:#fff;font:600 17px system-ui,sans-serif;text-align:center">
<div style="padding:24px"><div style="font-size:30px;font-weight:800;margin-bottom:10px">${ok ? 'Thank you!' : 'Payment cancelled'}</div>
<div>${ok ? `Your ${cr ? 'Credit' : 'purchase'} is on its way to your account. Go back to the game: it arrives there by itself in a few seconds.` : 'Nothing was charged.'}</div>
<p style="margin-top:22px"><a style="color:#4fe6ff" href="/play">Open the game</a></p></div></body>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': body.length });
  res.end(body);
}

// ------------------------------------------------------------------ /api: what account.js asks
function sendJson(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': b.length });
  res.end(b);
}
/** the request's body, or null if it's bigger than max */
function readBody(req, max) {
  return new Promise(resolve => {
    const parts = []; let n = 0, done = false;
    const end = v => { if (!done) { done = true; resolve(v); } };
    req.on('data', d => { if (done) return; n += d.length; if (n > max) { end(null); req.resume(); } else parts.push(d); });
    req.on('end', () => end(Buffer.concat(parts)));
    req.on('error', () => end(null));
    req.on('close', () => end(null));
  });
}
async function api(req, res, name) {
  const ip = clientIp(req);
  if (limited(ip, 'api', 240, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many requests: wait a moment.' });
  // (db: the accounts database's last answer was fine; null: not asked yet. Not fine: dbWhy says why
  // (DB_WHY), and it's asked again now and then, so this turns true by itself once it's fixed)
  if (name === 'hello' || name === 'store') {
    if (Store.on && Store.ok === false && Store.check && Date.now() - Store.checkedAt > 20000) Store.check().catch(() => {});
    return sendJson(res, 200, { ok: true, accounts: Store.on, db: Store.on ? Store.ok : false, dbWhy: Store.on && Store.ok === false ? Store.why : undefined, store: storeInfo() });
  }
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only.' });
  const raw = await readBody(req, name === 'pic' ? 320 * 1024 : name === 'texup' ? Math.ceil(TEX_MAX * 4 / 3) + 8192 : MAX_SAVE + 4096);
  if (!raw) return sendJson(res, 413, { ok: false, error: 'Too big.' });
  let m = null;
  try { m = JSON.parse(raw.toString('utf8')); } catch (e) { /* bad body */ }
  if (!m || typeof m !== 'object') return sendJson(res, 400, { ok: false, error: 'Bad request.' });
  if (!Store.on) return sendJson(res, 503, { ok: false, error: 'This server doesn\'t keep accounts.' });
  if (Object.prototype.hasOwnProperty.call(SOCIAL, name)) {
    const me = await sessionAccount(m.token);
    if (!me && name !== 'profile' && name !== 'search' && name !== 'psinfo') return sendJson(res, 401, { ok: false, error: 'Log in first.' });
    const r = await SOCIAL[name](me, m, req, ip);
    return sendJson(res, r.ok === false ? r.code || 400 : 200, r);
  }
  switch (name) {
    case 'signup': {     // {name: username, pass, dn: display name (none: the username)}
      const nm = String(m.name || '').trim(), pass = String(m.pass || ''), dn = String(m.dn || '').trim().replace(/\s+/g, ' ') || nm;
      const e = badName(nm) || badDisplayName(dn) || badPass(pass, nm);
      if (e) return sendJson(res, 400, { ok: false, error: e });
      if (limited(ip, 'signup', 8, 3600000)) return sendJson(res, 429, { ok: false, error: 'Too many new accounts from here: try again later.' });
      const key = nm.toLowerCase();
      if (await getAccount(key)) return sendJson(res, 409, { ok: false, error: 'That username is already taken.' });
      const salt = crypto.randomBytes(16).toString('hex'), hash = await hashPass(pass, salt);
      const a = { key, id: await newUserId(key), name: nm, dn, salt, hash, created: Date.now(), data: null, savedAt: 0, paid: { cubes: 0, prem: false, ids: [] } };
      // (only if nobody took the name meanwhile: two sign-ups at once, one gets it)
      if (!await Store.add('acct:' + key, a)) return sendJson(res, 409, { ok: false, error: 'That username is already taken.' });
      remember(accCache, key, a);
      indexAccount(a);
      log(`new account: ${nm} (User ID ${a.id})`);
      return sendJson(res, 200, Object.assign({ ok: true }, whoOf(a), { token: await newSession(a), data: null, paid: paidOf(a) }));
    }
    case 'login': {
      if (limited(ip, 'login', 15, 300000)) return sendJson(res, 429, { ok: false, error: 'Too many tries: wait a few minutes.' });
      const nm = String(m.name || '').trim(), a = nm && nm.length <= 20 ? await getAccount(nm.toLowerCase()) : null;
      // (nouser: the game may still have it from before accounts were kept here, and moves it up)
      if (!a) return sendJson(res, 401, { ok: false, code: 'nouser', error: 'Incorrect username or password.' });
      const h = Buffer.from(await hashPass(String(m.pass || '').slice(0, 200), a.salt), 'hex'), want = Buffer.from(a.hash, 'hex');
      if (h.length !== want.length || !crypto.timingSafeEqual(h, want)) return sendJson(res, 401, { ok: false, error: 'Incorrect username or password.' });
      return sendJson(res, 200, Object.assign({ ok: true }, whoOf(a), { token: await newSession(a), data: a.data, paid: paidOf(a), theme: a.theme || null }));
    }
    case 'session': {      // still logged in? (the game opening)
      const a = await sessionAccount(m.token);
      // (code out: this login really is over. Any other answer, the game keeps it and tries again later)
      if (!a) return sendJson(res, 401, { ok: false, code: 'out', error: 'Logged out.' });
      return sendJson(res, 200, Object.assign({ ok: true }, whoOf(a), { data: a.data, paid: paidOf(a) }));
    }
    case 'save': {
      // (from a game that was kicked: refused, so it can't write over the save of the game playing now)
      if (typeof m.gid === 'string' && kicked.has(m.gid)) return sendJson(res, 409, { ok: false, code: 'kicked', error: KICK_273.text, kick: KICK_273 });
      const a = await sessionAccount(m.token), d = m.data;
      if (!a) return sendJson(res, 401, { ok: false, error: 'Logged out.' });
      if (!d || typeof d !== 'object' || Array.isArray(d)) return sendJson(res, 400, { ok: false, error: 'Bad save.' });
      a.data = d; a.data.name = shownName(a); a.savedAt = +d.savedAt || Date.now();
      if (a.look) Object.assign(a.data, a.look);      // (the look's the website's: a game's older copy doesn't change it)
      await putAccount(a);
      return sendJson(res, 200, { ok: true, paid: paidOf(a) });
    }
    case 'paid': {         // a payment came in yet? (the game asks while you're paying)
      const a = await sessionAccount(m.token);
      if (!a) return sendJson(res, 401, { ok: false, error: 'Logged out.' });
      return sendJson(res, 200, { ok: true, paid: paidOf(a) });
    }
    case 'logout': {
      if (isToken(m.token)) { const id = tokenId(m.token); sessCache.delete(id); await Store.del('sess:' + id); }
      return sendJson(res, 200, { ok: true });
    }
    case 'buy': {          // Stripe's payment page for one of PRODUCTS
      if (!payOn()) return sendJson(res, 503, { ok: false, error: 'Real-money purchases aren\'t switched on for this server yet.' });
      const a = await sessionAccount(m.token), it = PRODUCTS.find(x => x.id === m.item && !x.old);
      if (!a) return sendJson(res, 401, { ok: false, error: 'Log in again to buy.' });
      if (!it) return sendJson(res, 400, { ok: false, error: 'No such item.' });
      if (it.pass && paidOf(a).prem) return sendJson(res, 400, { ok: false, error: 'You already have the Premium Pass.' });
      if (limited(ip, 'buy', 12, 600000)) return sendJson(res, 429, { ok: false, error: 'Too many tries: wait a few minutes.' });
      const base = publicUrl(req);
      const r = await stripeApi('checkout/sessions', {
        mode: 'payment', client_reference_id: a.key, 'metadata[account]': a.key, 'metadata[item]': it.id,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(Math.round(it.usd * 100)),
        'line_items[0][price_data][product_data][name]': 'Web Rivals: ' + it.name,
        success_url: base + '/paid?ok=1', cancel_url: base + '/paid?ok=0' });
      if (!r.json || !r.json.url) { log('stripe: ' + String(r.text).slice(0, 300)); return sendJson(res, 502, { ok: false, error: 'The payment page couldn\'t be opened: try again later.' }); }
      return sendJson(res, 200, { ok: true, url: r.json.url });
    }
    case 'spend': {        // one of PRODUCTS with the account's Credit ({item, usd: the price the game showed}): at once, no payment page
      if (!creditOn()) return sendJson(res, 503, { ok: false, error: 'Credit isn\'t switched on for this server.' });
      const a = await sessionAccount(m.token), it = PRODUCTS.find(x => x.id === m.item && !x.old);
      if (!a) return sendJson(res, 401, { ok: false, error: 'Log in again to buy.' });
      if (!it) return sendJson(res, 400, { ok: false, error: 'No such item.' });
      if (limited(ip, 'spend', 30, 600000)) return sendJson(res, 429, { ok: false, error: 'Too many purchases at once: wait a few minutes.' });
      const c = Math.round(it.usd * 100);
      // (its price changed since the game showed it: nothing's bought, and the game shows the new one)
      if (Math.round(+m.usd * 100) !== c) return sendJson(res, 409, { ok: false, code: 'price', error: `Its price is ${usd(c)} now: have another look.`, store: storeInfo() });
      if (it.pass && paidOf(a).prem) return sendJson(res, 400, { ok: false, error: 'You already have the Premium Pass.' });
      const free = roleOf(a) === 'owner';                  // (the Owner's Credit has no end: nothing's taken)
      if (!free && creditOf(a) < c) return sendJson(res, 402, { ok: false, code: 'short', error: `Not enough Credit: you have ${usd(creditOf(a))}.`, paid: paidOf(a) });
      // (taken and given in one go, before anything else can run: a second click can't spend it twice)
      if (!free) walletAdd(a, -c, it.id);
      give(a, it);
      try { await putAccount(a); } catch (e) {
        // (not written: this server's copy went too, so the account is as it was)
        log(`credit: ${a.name} buying ${it.id} not saved (${e.message})`);
        return sendJson(res, 409, { ok: false, code: 'nosave', error: 'The game server couldn\'t save that: nothing was taken. Try again in a moment.' });
      }
      log(`credit: ${a.name} bought ${it.id} for ${usd(c)} (${usd(creditOf(a))} left)`);
      return sendJson(res, 200, { ok: true, paid: paidOf(a) });
    }
    case 'addcredit': {    // Stripe's payment page for Credit ({n}: one of CREDIT_ADD, in cents; back: 'account', from the website)
      if (!creditOn() || !payOn()) return sendJson(res, 503, { ok: false, error: 'Adding Credit isn\'t switched on for this server yet.' });
      const a = await sessionAccount(m.token), n = Math.round(+m.n || 0);
      if (!a) return sendJson(res, 401, { ok: false, error: 'Log in again to add Credit.' });
      if (roleOf(a) === 'owner') return sendJson(res, 400, { ok: false, error: 'Your Credit has no end: there\'s nothing to add.' });
      if (!CREDIT_ADD.includes(n)) return sendJson(res, 400, { ok: false, error: 'Pick one of the amounts.' });
      if (creditOf(a) + n > CREDIT_MAX) return sendJson(res, 400, { ok: false, error: `An account holds at most ${usd(CREDIT_MAX)} of Credit, and you have ${usd(creditOf(a))}.` });
      if (limited(ip, 'buy', 12, 600000)) return sendJson(res, 429, { ok: false, error: 'Too many tries: wait a few minutes.' });
      const base = publicUrl(req), site = m.back === 'account';
      const r = await stripeApi('checkout/sessions', {
        mode: 'payment', client_reference_id: a.key, 'metadata[account]': a.key, 'metadata[add]': String(n),
        'payment_intent_data[metadata][account]': a.key, 'payment_intent_data[metadata][add]': String(n),
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(n),
        'line_items[0][price_data][product_data][name]': 'Web Rivals Credit: ' + usd(n),
        success_url: base + (site ? '/account?paid=1' : '/paid?ok=1&credit=1'), cancel_url: base + (site ? '/account' : '/paid?ok=0') });
      if (!r.json || !r.json.url) { log('stripe: ' + String(r.text).slice(0, 300)); return sendJson(res, 502, { ok: false, error: 'The payment page couldn\'t be opened: try again later.' }); }
      return sendJson(res, 200, { ok: true, url: r.json.url });
    }
  }
  return sendJson(res, 404, { ok: false, error: 'No such thing.' });
}
/** every http request: the api, Stripe, the thank-you page, else the game's files */
async function handle(req, res) {
  let p;
  try { p = new URL(req.url, 'http://x').pathname; } catch (e) { res.writeHead(400); res.end(); return; }
  try {
    if (p.startsWith('/api/')) { await api(req, res, p.slice(5)); return; }
    if (p === '/stripe/webhook' && req.method === 'POST') { await stripeWebhook(req, res); return; }
    if (p === '/paid') { paidPage(req, res); return; }
    // Leave (from the "Disconnected" message): the website's home, as Roblox's app goes back to its
    // home page (their ask, 2026-12-09; it was a black page that said you'd left)
    if (p === '/left') { res.writeHead(302, { Location: '/home', 'Cache-Control': 'no-store' }); res.end(); return; }
    // (the game is /play; /play/ would load its scripts from the wrong folder)
    if (p === '/play/' || p === '/studio/') { res.writeHead(301, { Location: p.slice(0, -1) + new URL(req.url, 'http://x').search }); res.end(); return; }
    // a map's picture (/mappic/<id>.jpg; ?v=: when it was drawn, kept a week): the Studio's page draws them (mpicPut)
    const mq = /^\/mappic\/([a-z0-9_-]{1,24})\.jpg$/.exec(p);
    if (mq && (req.method === 'GET' || req.method === 'HEAD')) { await mpicFile(req, res, mq[1]); return; }
    if (p === '/game/mapfiles.js' && (req.method === 'GET' || req.method === 'HEAD')) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : mapFilesJs);
      return;
    }
    const tq = /^\/tex\/([a-f0-9]{16})$/.exec(p);
    if (tq && (req.method === 'GET' || req.method === 'HEAD')) { await texFile(req, res, tq[1]); return; }
    if ((req.method === 'GET' || req.method === 'HEAD') && SITE.test(p)) { sitePage(req, res); return; }
    // a profile's address is Roblox's, by User ID: /users/<id>/profile (their ask, 2026-12-09). The
    // one by username (older links) goes there
    const pn = /^\/profile\/(\w{1,20})\/?$/.exec(p);
    if (pn && (req.method === 'GET' || req.method === 'HEAD')) {
      const a = Store.on ? await byName(pn[1]) : null;
      if (a && a.id) { res.writeHead(302, { Location: '/users/' + a.id + '/profile', 'Cache-Control': 'no-store' }); res.end(); }
      else sitePage(req, res);
      return;
    }
    const pm = /^\/pic\/(\w{1,20})\/(head|body)\.png$/.exec(p);
    if (pm && (req.method === 'GET' || req.method === 'HEAD')) { await picFile(req, res, pm[1].toLowerCase(), pm[2]); return; }
  } catch (e) {
    log(`${p}: ${e.message}`);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Server error: try again.' });
    else res.end();
    return;
  }
  serveFile(req, res);
}

// ------------------------------------------------------------------ friends and private servers
/* Friends (their ask, 2026-12-09: "a new friend system like Roblox"): a request, then accepted or
   declined; at most 200 friends (Roblox's number); unfriend; block (no requests or gifts from them,
   and they can't join your private server; the games hide a blocked player's chat). Friends see
   where each other are playing and can join them there. Kept on the accounts (a.soc), so only for
   players logged in to one.
   Private servers, as Roblox's "Configure Private Server" page has them: one per account, free; a
   name; Allow Joining (off: nobody gets in, and its link stops working); Friends Allowed (the
   owner's friends get in); Server Members (up to 50 people let in by name); and a link (Generate:
   a new one, the old one stops working). Anyone with the link gets in, guests too. In one, any
   weapon can be picked and nothing is counted (the games' rule: net.js Net.ps). */
const MAX_FRIENDS = 200, MAX_REQS = 100, MAX_BLOCKS = 300, MAX_MEMBERS = 50, MAX_GIFTS = 50;
const GIFT_MAX = 100000, GIFT_MAX_OWNER = 1000000;     // (the most cubes one gift can be: a player's, the Owner's)
const DEVICES = ['pc', 'phone', 'pad'];
const WID = /^\w{1,40}$/;             // a wrap's id (weapon_look) or a spec
const online = new Map();             // account key -> its games online now (a Set of players)
const sys = (p, text) => p.conn.send({ t: 'sys', text });
const no = (error, code) => ({ ok: false, error, code: code || 400 });

/** an account's friends, requests (i: to you, o: from you), blocked and privacy, set up */
function soc(a) {
  const s = a.soc && typeof a.soc === 'object' ? a.soc : (a.soc = {});
  for (const k of ['f', 'i', 'o']) if (!Array.isArray(s[k])) s[k] = [];
  if (!Array.isArray(s.b)) s.b = [];
  if (!s.pr || typeof s.pr !== 'object') s.pr = { req: 1, join: 1 };
  return s;
}
const inList = (l, k) => l.some(e => e.k === k);
function outList(l, k) { const i = l.findIndex(e => e.k === k); if (i >= 0) l.splice(i, 1); return i >= 0; }
async function byName(name) {
  const n = String(name || '').trim();
  return n && n.length <= 20 && /^\w+$/.test(n) ? getAccount(n.toLowerCase()) : null;
}
/** the level the save's XP makes (game/progress.js level()) */
function levelOf(xp) {
  let lv = 1, left = Math.max(0, Math.min(1e9, +xp || 0));
  while (lv < 9999 && left >= 100 + 25 * (lv - 1)) { left -= 100 + 25 * (lv - 1); lv++; }
  return lv;
}
/** what anyone may see of an account: small (lists) or full (its profile page) */
function cardOf(a, full) {
  const d = a.data && typeof a.data === 'object' ? a.data : {}, st = d.stats && typeof d.stats === 'object' ? d.stats : {};
  const c = { n: a.name, dn: shownName(a), id: a.id || 0, c: cleanColors(a.look || d), lv: levelOf(d.xp), pic: a.pic ? a.pic.at : 0 };
  if (!full) return c;
  const wo = {}, on = d.wrapOn && typeof d.wrapOn === 'object' ? d.wrapOn : {};
  for (const k of Object.keys(on).slice(0, 16)) if (ID.test(k) && typeof on[k] === 'string' && WID.test(on[k] === '*' ? 'x' : on[k])) wo[k] = on[k];
  const wi = d.wrapInv && typeof d.wrapInv === 'object' ? Object.keys(d.wrapInv).filter(k => ID.test(k) && d.wrapInv[k]).slice(0, 16) : [];
  return Object.assign(c, { at: a.created || 0, ab: typeof a.about === 'string' ? a.about : '', sk: count(d.streak), bs: count(d.bestStreak),
    w: count(st.wins), k: count(st.kills), m: count(st.matches), ow: Array.isArray(d.owned) ? d.owned.filter(x => typeof x === 'string' && ID.test(x)).slice(0, 32) : [],
    wn: Array.isArray(d.wraps) ? d.wraps.length : 0, wo, wi, paint: typeof d.paint === 'string' && ID.test(d.paint) ? d.paint : null,
    prem: !!(a.paid && a.paid.prem) || !!(d.pass && d.pass.prem), seen: a.seen || 0 });
}
/** these accounts' small cards ([{k}]), plus whatever extra() adds to each */
async function cards(list, extra) {
  const out = await Promise.all(list.map(async e => {
    const a = await getAccount(e.k).catch(() => null);
    return a ? Object.assign(cardOf(a), extra ? extra(e, a) : {}) : null;
  }));
  return out.filter(Boolean);
}
/** me and them: 'self', 'friend', 'out' (I asked them), 'in' (they asked me), 'blocked' (I blocked them) or 'none' */
function relOf(me, t) {
  if (!me) return 'none';
  if (me.key === t.key) return 'self';
  const s = soc(me);
  if (s.b.includes(t.key)) return 'blocked';
  if (inList(s.f, t.key)) return 'friend';
  if (inList(s.o, t.key)) return 'out';
  if (inList(s.i, t.key)) return 'in';
  return 'none';
}

/** where an account is playing now, for its friends (null: offline). st: lobby, range or match */
function whereIs(key) {
  const set = online.get(key);
  if (!set) return null;
  for (const o of set) if (o.room) return { r: o.room.id, ps: o.room.ps ? 1 : 0, psn: o.room.ps ? o.room.psName : '', st: o.match ? 'match' : o.spec ? 'spec' : o.w === 1 ? 'range' : o.w === 4 ? 'studio' : 'lobby', n: o.room.players.size };
  return { r: 0, ps: 0, psn: '', st: 'lobby', n: 0 };
}
/** an account's games: something of theirs changed (they ask for it again). note: a toast for
    them (req: a friend request, acc: accepted, gift, ps: you're a member of their server); on: a
    friend came, went or moved */
function poke(key, extra) {
  const set = online.get(key);
  if (!set) return;
  const msg = JSON.stringify(Object.assign({ t: 'soc' }, extra || {}));
  for (const o of set) o.conn.send(msg);
}
/** an account came online, went, moved server or started / ended a match: its friends hear (once,
    a second later: moving server is a leave and a join) */
const tellT = new Map();
function tellFriends(key) {
  if (!key || tellT.has(key)) return;
  tellT.set(key, setTimeout(async () => {
    tellT.delete(key);
    try { const a = await getAccount(key); if (a) for (const e of soc(a).f) poke(e.k, { on: 1 }); } catch (e) { /* the database: next time */ }
  }, 1000));
}
/** the account a game is logged in to (from its login token; none: a guest) */
async function link(p, tok) {
  const a = Store.on && isToken(tok) ? await sessionAccount(tok).catch(() => null) : null;
  await bansLoad().catch(() => null);
  if (p.conn.dead || p.kicked) return;
  // (banned, the account or this device: out, before it takes the account from anywhere)
  const b = banOn(a && a.key, p.did);
  if (b) {
    if (a && b.k === a.key && p.did && !b.dev.includes(p.did) && b.dev.length < 10) { b.dev.push(p.did); bansSave().catch(() => {}); }   // (and this device too, now)
    sendOut(p, banMsg(b));
    return;
  }
  setAcct(p, a);
}
/* One game per account, as Roblox's (their ask, 2026-12-09): an account's game joining while it's
   already playing somewhere else takes it over. The other game is told why, in Roblox's words
   (Error Code 273), and disconnected; it doesn't reconnect by itself, and saves nothing more (net.js).
   gid: each game's own id, new every time the game is opened. The account's game is the last one
   to join (owner); the one before is kicked (kicked: its gid) even if its link was down just then
   (it's told when it comes back), and its saves are refused, so an older save can never write over
   the newer game's. Its Reconnect opens the game again (a new gid), which takes the account back
   the same way. */
const KICK_273 = { t: 'kick', code: 273, title: 'Disconnected', text: 'Same account launched experience from different device. Reconnect if you prefer to use this device.' };
const GID = /^[0-9a-f]{16,40}$/;
const kicked = new Map();             // gid -> when its game was kicked (forgotten a day later)
const owner = new Map();              // account key -> the gid of its game now (the last one to join)
setInterval(() => { const now = Date.now(); for (const [g, t] of kicked) if (now - t > 86400000) kicked.delete(g); }, 3600000);
function kickOut(o, why) {
  o.kicked = true;
  if (o.gid) kicked.set(o.gid, Date.now());
  o.conn.send(KICK_273);
  setTimeout(() => o.conn.close(4001), 300);          // (once the message is on its way)
  if (why) log(why);
}
/** p's game is the account's now: its other games go (this same game's old link, still open while
    it reconnects: only closed, never kicked) */
function takeOver(o, p) {
  const same = !!o.gid && o.gid === p.gid;
  o.kicked = true;
  leave(o); setAcct(o, null);
  if (same) { o.conn.close(1000); return; }
  kickOut(o, `${p.dn || p.uname}'s account joined from another device: the game that was playing (${o.dev}) is disconnected`);
}
function setAcct(p, a) {
  const key = a ? a.key : null;
  if (p.acct === key) return;
  if (p.acct) {
    const set = online.get(p.acct);
    if (set) { set.delete(p); if (!set.size) { online.delete(p.acct); lastSeen(p.acct); } }
    tellFriends(p.acct);
  }
  p.acct = key; p.uname = a ? a.name : null; p.uid = a ? a.id || null : null; p.dn = a ? shownName(a) : null; p.role = roleOf(a);
  p.look = a && a.look ? cleanColors(a.look) : null;           // (the website's Avatar Editor's: lookSet)
  if (p.look) p.colors = p.look;
  if (key && p.gid) { const was = owner.get(key); if (was && was !== p.gid) kicked.set(was, Date.now()); owner.set(key, p.gid); }
  if (key) for (const o of [...(online.get(key) || [])]) if (o !== p) takeOver(o, p);    // (one game per account: first, so its name is free)
  if (a) { p.want = p.dn; if (p.room) p.name = uniqueName(p.room, p.want, p); }      // (shown as their Display Name)
  if (key) { if (!online.has(key)) online.set(key, new Set()); online.get(key).add(p); tellFriends(key); }
}
/** when they were last online (their profile says). Kept apart from the account, so writing it
    never writes the account back: a save that arrives as they leave (the game sends what's waiting
    when its tab closes), or one an updated server took while this one stops, stays as it is. Not
    while stopping: everyone leaves at once then, and is back on the new server a moment later */
function lastSeen(key) { if (!stopping) Store.set('seen:' + key, Date.now()).catch(() => {}); }
const seenOf = async a => Math.max(a.seen || 0, +(await Store.get('seen:' + a.key).catch(() => 0)) || 0);

/* The Owner, admins, kicks and bans (their ask, 2026-12-13). The account with User ID 1 is the
   game's Owner. The Owner makes other accounts admins (a.admin) and takes that back. Admins kick and
   ban, from the player card in the game or a profile on the website; nobody acts on the Owner, and
   only the Owner acts on an admin. A kick sends a player out of the game with its reason (they can
   come back). A ban keeps them out until it ends (no length: for good): it's on the account and on
   the devices its games played on (DID: each browser's own id, account.js), so a new account on that
   device is kept out too; a guest's is on its device only. Every admin sees the bans (who, who by,
   why, from when until when), and can change a ban's length or lift it. The bans are one record in
   the database (bans: { n: the next ban's number, list }), kept here and read again now and then
   (another server running for a moment, during an update, sees the same ones) */
const roleOf = a => !a ? null : a.id === 1 ? 'owner' : a.admin ? 'admin' : null;
/** can this account kick and ban that one (them: an account; null: a guest)? */
function canModerate(me, them) {
  const r = roleOf(me);
  if (!r) return false;
  if (!them) return true;
  if (them.key === me.key) return false;
  const tr = roleOf(them);
  return !tr || (tr === 'admin' && r === 'owner');
}
const DID = /^[0-9a-f]{24}$/;
const MAX_BAN_S = 100 * 365 * 86400;       // (a ban's longest length, seconds: a hundred years)
let bans = null, bansAt = 0, bansP = null;
/** the bans (fresh: read again from the database first, as before a change) */
function bansLoad(fresh) {
  if (!Store.on) return Promise.resolve(bans || (bans = { n: 1, list: [] }));
  if (bans && !fresh && Date.now() - bansAt < 30000) return Promise.resolve(bans);
  if (!bansP) bansP = Store.get('bans').then(v => { bans = v && Array.isArray(v.list) ? v : bans || { n: 1, list: [] }; bansAt = Date.now(); return bans; })
    .finally(() => { bansP = null; });
  return bansP;
}
/** the bans, written (the ones over, past the latest 300 of them, go) */
function bansSave() {
  const over = bans.list.filter(b => !banLive(b));
  if (over.length > 300) { const drop = new Set(over.slice(0, over.length - 300)); bans.list = bans.list.filter(b => !drop.has(b)); }
  return Store.set('bans', bans);
}
const banLive = (b, now) => !b.off && (!b.until || b.until > (now || Date.now()));
/* reports (their ask, 2026-12-17: Roblox's Esc menu, and its Report tab; game/gamemenu.js). A player's: who, why,
   what more, the last things the one reported said in the server (from here, not from the game that sent it), and
   where. Or something wrong with the game. The Owner and admins read them on the website (/reports:
   game/sitereports.js) and mark them done. The latest REPORT_MAX are kept, the done ones going first */
const REPORT_MAX = 500, REPORT_SAID = 8, REPORT_TEXT = 300;
const REPORT_WHY = { cheat: 'Cheating or exploiting', bully: 'Bullying or harassment', chat: 'Swearing or rude chat', name: 'A bad name or avatar',
  scam: 'Scamming', team: 'Teaming in Free For All', other: 'Something else' };
let reports = null, reportsAt = 0, reportsP = null;
function reportsLoad(fresh) {
  if (!Store.on) return Promise.resolve(reports || (reports = { n: 1, list: [] }));
  if (reports && !fresh && Date.now() - reportsAt < 30000) return Promise.resolve(reports);
  if (!reportsP) reportsP = Store.get('reports').then(v => { reports = v && Array.isArray(v.list) ? v : reports || { n: 1, list: [] }; reportsAt = Date.now(); return reports; })
    .finally(() => { reportsP = null; });
  return reportsP;
}
function reportsSave() {
  let over = reports.list.length - REPORT_MAX;
  if (over > 0) {
    const drop = new Set(reports.list.filter(r => r.done).slice(0, over));
    over -= drop.size;
    for (const r of reports.list) { if (over <= 0) break; if (!r.done && !drop.has(r)) { drop.add(r); over--; } }
    reports.list = reports.list.filter(r => !drop.has(r));
  }
  return Store.set('reports', reports);
}
/** a player's report ({kind: 'p', id: who in your server, why, text} or {kind: 'g', text}): kept, and the game told ('rep') */
async function reportIn(p, m) {
  const say = (ok, error) => p.conn.send(ok ? { t: 'rep', ok: true } : { t: 'rep', ok: false, error });
  if (!p.room) return;
  if (limited(p.acct ? 'acct:' + p.acct : 'dev:' + (p.did || 'p' + p.id), 'report', 10, 3600000)) return say(false, 'That\'s a lot of reports: wait a while before the next.');
  const kind = m.kind === 'g' ? 'g' : 'p';
  const text = String(m.text == null ? '' : m.text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, REPORT_TEXT);
  const why = kind === 'p' ? (Object.prototype.hasOwnProperty.call(REPORT_WHY, m.why) ? m.why : '') : '';
  const them = kind === 'p' ? p.room.players.get(+m.id) : null;
  if (kind === 'p' && (!them || them === p)) return say(false, 'They\'re not in this server any more.');
  if (kind === 'p' && !why) return say(false, 'Pick what they did.');
  if (kind === 'g' && text.length < 4) return say(false, 'Tell us what\'s wrong.');
  const d = await reportsLoad(true), r = p.room;
  const who = o => ({ n: o.uname || null, dn: o.dn || o.name, uid: o.uid || 0 });
  d.list.push({ id: d.n++, at: Date.now(), kind, why, text, by: who(p), who: them ? who(them) : null,
    said: them ? (them.said || []).slice(-REPORT_SAID) : [],
    where: { room: r.id, ps: !!r.ps, ffa: !!r.ffa, match: !!(p.match || (them && them.match)) }, done: null });
  await reportsSave();
  log(`report: ${p.uname || 'a guest'} reported ${them ? (them.uname || them.name) + ' (' + why + ')' : 'the game'}`);
  say(true);
}
/** the ban keeping this account or this device out now (null: none) */
function banOn(key, did) {
  if (!bans || (!key && !did)) return null;
  const now = Date.now();
  return bans.list.find(b => banLive(b, now) && ((key && b.k === key) || (did && b.dev.includes(did)))) || null;
}
/** a ban as an admin sees it (the Bans list, a profile) */
const banView = b => ({ id: b.id, n: b.n, dn: b.dn, uid: b.uid || 0, by: b.by, byDn: b.byDn, why: b.why, at: b.at, until: b.until, live: banLive(b),
  off: b.off || null, ed: b.ed.length ? b.ed[b.ed.length - 1] : null });
/** what a kick or a ban says to the game it sends out (net.js onKick; Roblox's codes: 267 a kick, 600 a ban) */
const kickMsg = why => ({ t: 'kick', kind: 'kick', code: 267, title: 'Disconnected', why, text: 'You were kicked from this experience' + (why ? ': ' + why : '.') });
const banMsg = b => ({ t: 'kick', kind: 'ban', code: 600, title: 'Banned', why: b.why, until: b.until,
  text: 'You\'re banned from this experience' + (b.until ? ' until ' + new Date(b.until).toUTCString() : ' for good') + '.' + (b.why ? ' Reason: ' + b.why : '') });
/** out of the game with that message: it doesn't reconnect by itself (its Leave goes to the website) */
function sendOut(o, msg) {
  if (o.kicked) return;
  o.kicked = true;
  o.conn.send(msg);
  setTimeout(() => o.conn.close(4001), 300);          // (once the message is on its way)
}
/** a kick's or a ban's reason, as it's kept */
const cleanWhy = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
/** a ban's length (seconds; 0: for good) in ms, or null: not one */
function banLen(v) {
  const n = Math.floor(+v);
  return n >= 0 && n <= MAX_BAN_S ? n * 1000 : null;
}
function playerById(id) {
  for (const r of rooms.values()) { const p = r.players.get(id); if (p) return p; }
  return null;
}
/** who an admin's kick or ban is for ({name}: an account, and its games in play; {pid}: a player in a
    server, a guest too): { a: the account (null: a guest), ps: their games, who, dev }, or err: why not */
async function modTarget(me, m) {
  if (!roleOf(me)) return { err: no('Only admins can do that.', 403) };
  let a = null, ps = [];
  if (m.pid !== undefined && m.pid !== null) {
    const p = playerById(Math.floor(+m.pid));
    if (!p || p.kicked) return { err: no('That player isn\'t in the game any more.', 404) };
    a = p.acct ? await getAccount(p.acct) : null;
    ps = a ? [...(online.get(a.key) || [])] : [p];
  } else {
    a = await byName(m.name);
    if (!a) return { err: no('No player has that username.', 404) };
    ps = [...(online.get(a.key) || [])];
  }
  if (a && a.key === me.key) return { err: no('That\'s you!') };
  if (!canModerate(me, a)) return { err: no(roleOf(a) === 'owner' ? 'Nobody can do that to the Owner.' : 'Only the Owner can do that to an admin.', 403) };
  const who = a ? { k: a.key, n: a.name, dn: shownName(a), uid: a.id || 0 } : { k: null, n: null, dn: ps[0].name, uid: 0 };
  return { a, ps, who, dev: [...new Set(ps.map(o => o.did).filter(Boolean))] };
}

/** a game connecting: who it is (logged in, or a guest), then its server: the private server or
    the friend it came for (a link, ?join=), else the one it was in, else the fullest */
async function hello(p, m) {
  p.gid = typeof m.gid === 'string' && GID.test(m.gid) ? m.gid : null;
  p.did = typeof m.did === 'string' && DID.test(m.did) ? m.did : null;
  if (p.gid && kicked.has(p.gid)) { kickOut(p); return; }      // (kicked, and back by itself: still kicked)
  p.want = cleanName(m.name); p.colors = cleanColors(m.colors); p.wins = count(m.wins); p.kills = count(m.kills);
  p.dev = DEVICES.includes(m.dev) ? m.dev : 'pc';
  cleanBadges(p, m);
  await link(p, m.tok);
  let room = null;
  if (!p.conn.dead && m.ps && typeof m.ps === 'object') room = await psRoom(p, m.ps);
  else if (!p.conn.dead && typeof m.pj === 'string' && webInvRoom(p, m.pj)) room = webInvRoom(p, m.pj);     // (a website party invite's JOIN: partyWebAccept)
  else if (!p.conn.dead && typeof m.fj === 'string') room = await friendRoom(p, m.fj);
  if (p.conn.dead || p.room || p.kicked) return;              // (kicked meanwhile: another game took the account)
  enter(p, room || pickRoom(+m.room));
  if (typeof m.pj === 'string') partyWebAccept(p, m.pj);
  webInvDeliver(p);
}
/** why this player can't get into that private server (null: they can). byLink: they have its link */
function psDenied(owner, p, byLink) {
  const ps = owner.ps;
  if (!ps || !ps.on) return 'That private server is closed: its owner turned Allow Joining off.';
  if (p.acct && soc(owner).b.includes(p.acct)) return 'You can\'t join that private server.';
  if (byLink || p.acct === owner.key) return null;
  if (p.acct && ps.mem.includes(p.acct)) return null;
  if (p.acct && ps.fr && inList(soc(owner).f, p.acct)) return null;
  return p.acct ? 'You don\'t have access to that private server.' : 'Log in to join private servers (or ask for its link).';
}
/** the private server asked for ({code}: its link, {own}: its owner's name), or null (told why) */
async function psRoom(p, q) {
  let owner = null, byLink = false;
  if (typeof q.code === 'string' && /^[0-9a-f]{32}$/.test(q.code)) {
    const c = await Store.get('pscode:' + q.code);
    owner = c && c.k ? await getAccount(c.k) : null;
    if (!owner || !owner.ps || owner.ps.code !== q.code) { sys(p, 'That private server link doesn\'t work any more: ask for a new one.'); return null; }
    byLink = true;
  } else if (typeof q.own === 'string') {
    owner = await byName(q.own);
    if (!owner || !owner.ps) { sys(p, 'That private server doesn\'t exist.'); return null; }
  } else return null;
  const why = psDenied(owner, p, byLink);
  if (why) { sys(p, why); return null; }
  const room = psRooms.get(owner.key) || newRoom(owner.key, owner.ps.name, owner.name);
  if (room !== p.room && room.players.size >= MAX_PLAYERS) { sys(p, 'That private server is full.'); return null; }
  return room;
}
/** a friend's server, to join them in it, or null (told why) */
async function friendRoom(p, name) {
  if (!p.acct) { sys(p, 'Log in to join your friends.'); return null; }
  const t = await byName(name);
  if (!t) { sys(p, 'No player has that username.'); return null; }
  const ts = soc(t);
  if (!inList(ts.f, p.acct)) { sys(p, 'You can only join your friends.'); return null; }
  if (!ts.pr.join) { sys(p, t.name + ' isn\'t letting anyone join them.'); return null; }
  let room = null;
  for (const o of online.get(t.key) || []) if (o.room) { room = o.room; break; }
  if (!room) { sys(p, t.name + ' isn\'t online.'); return null; }
  if (room.ps) {
    const owner = await getAccount(room.ps).catch(() => null), why = owner ? psDenied(owner, p, false) : 'That private server is closed.';
    if (why) { sys(p, `${t.name} is in a private server you can't join.`); return null; }
  }
  if (room !== p.room && room.players.size >= MAX_PLAYERS) { sys(p, `${t.name}'s server is full.`); return null; }
  return room;
}
const psName = n => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 50);
/** your private server as its page shows it */
async function psInfo(me, req) {
  const ps = me.ps, r = psRooms.get(me.key);
  return { name: ps.name, on: !!ps.on, fr: !!ps.fr, mem: await cards(ps.mem.map(k => ({ k }))), link: ps.code ? publicUrl(req) + '/share?ps=' + ps.code : '',
    n: r ? r.players.size : 0, at: ps.at || 0, max: MAX_MEMBERS };
}
/** you and them friends now (the request either way goes) */
async function befriend(me, t) {
  const sm = soc(me), st = soc(t);
  if (!inList(sm.f, t.key)) {
    if (sm.f.length >= MAX_FRIENDS) return no('You have 200 friends: the most anyone can have.');
    if (st.f.length >= MAX_FRIENDS) return no(t.name + ' has the most friends anyone can have.');
  }
  outList(sm.i, t.key); outList(sm.o, t.key); outList(st.i, me.key); outList(st.o, me.key);
  const at = Date.now();
  if (!inList(sm.f, t.key)) sm.f.push({ k: t.key, at });
  if (!inList(st.f, me.key)) st.f.push({ k: me.key, at });
  await putAccount(me); await putAccount(t);
  poke(t.key, { note: 'acc', from: me.name, dn: shownName(me) }); poke(me.key);
  return { ok: true, rel: 'friend' };
}

// ------------------------------------------------------------------ email (codes)
/* Like Roblox (their ask, 2026-12-09): an account can have an email, verified with a code this server
   emails to it (6 digits, good for 15 minutes, 5 tries); the password can only be changed with a
   verified email, and with a code sent to it right then. The emails go out through an email
   service's HTTPS API, since Render's free servers can't send mail themselves (ports 25, 465 and
   587 are blocked there): BREVO_API_KEY (Brevo) or RESEND_API_KEY (Resend), and MAIL_FROM, the
   address they come from (verified with that service). Neither set: on this computer the code is
   written in this window instead, to try it; on Render, players are told email isn't set up yet.
   An address is only shown to its own account, hidden (c*****9@gmail.com), and never written in
   full to the log. */
const CODE_MIN = 15, CODE_TRIES = 5, CODE_GAP = 60000;
const mailOn = () => !!((process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) && process.env.MAIL_FROM);
const canMail = () => mailOn() || !process.env.RENDER;
const goodMail = e => typeof e === 'string' && e.length <= 254
  && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(e);
function maskMail(e) {
  const [u, d] = String(e).split('@');
  return (u.length <= 2 ? u[0] + '*' : u[0] + '*'.repeat(Math.min(6, u.length - 2)) + u[u.length - 1]) + '@' + d;
}
async function sendMail(to, subject, text, html) {
  const from = process.env.MAIL_FROM;
  if (process.env.BREVO_API_KEY && from) {
    const r = await httpsJson('https://api.brevo.com/v3/smtp/email', { headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { email: from, name: 'Blox Arena' }, to: [{ email: to }], subject, textContent: text, htmlContent: html }) });
    if (r.status >= 300) throw new Error('Brevo said ' + r.status + ': ' + String(r.text).slice(0, 200));
    return;
  }
  if (process.env.RESEND_API_KEY && from) {
    const r = await httpsJson('https://api.resend.com/emails', { headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Blox Arena <' + from + '>', to: [to], subject, text, html }) });
    if (r.status >= 300) throw new Error('Resend said ' + r.status + ': ' + String(r.text).slice(0, 200));
    return;
  }
  if (process.env.RENDER) throw new Error('no email service set up');
  log(`[email not sent: no email service set up] to ${maskMail(to)}: ${subject}. ${text}`);
}
/** a code emailed to addr, for why ('link': to verify the address; 'pass': to change the password).
    -> null, or why it couldn't be sent */
async function mailCode(a, why, addr, ip) {
  if (!canMail()) return 'This server can\'t send emails yet.';
  if (a.ecode && Date.now() - a.ecode.at < CODE_GAP) return 'Wait a minute before asking for another code.';
  if (limited(ip, 'mail', 12, 3600000) || limited('acct:' + a.key, 'mail', 6, 3600000)) return 'That\'s a lot of codes: try again later.';
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const what = why === 'pass' ? 'change your password' : 'verify your email';
  try {
    await sendMail(addr, `Your Blox Arena code: ${code}`,
      `Your Blox Arena code to ${what} is ${code}. It works for ${CODE_MIN} minutes. If you didn't ask for it, ignore this email: nothing changes without it.`,
      `<div style="font:16px/1.5 Arial,sans-serif;color:#1b1f27"><p>Your Blox Arena code to ${what}:</p>`
      + `<p style="font:800 32px Arial,sans-serif;letter-spacing:6px;margin:12px 0">${code}</p>`
      + `<p>It works for ${CODE_MIN} minutes. If you didn't ask for it, ignore this email: nothing changes without it.</p></div>`);
  } catch (e) { log(`email to ${maskMail(addr)} failed: ${e.message}`); return 'The email couldn\'t be sent: check the address, or try again later.'; }
  a.ecode = { h: codeHash(a, why, code), why, addr, exp: Date.now() + CODE_MIN * 60000, n: 0, at: Date.now() };
  await putAccount(a);
  return null;
}
const codeHash = (a, why, code) => crypto.createHash('sha256').update(a.key + ':' + why + ':' + String(code)).digest('hex');
/** is this the code that was sent (for why)? -> null, or what's wrong (a wrong one counts as a try) */
async function codeWrong(a, why, code) {
  const c = a.ecode;
  if (!c || c.why !== why || Date.now() > c.exp) return 'That code has run out: send a new one.';
  if (c.n >= CODE_TRIES) return 'Too many wrong codes: send a new one.';
  const h = Buffer.from(codeHash(a, why, String(code || '').trim()), 'hex'), want = Buffer.from(c.h, 'hex');
  if (h.length === want.length && crypto.timingSafeEqual(h, want)) return null;
  c.n++;
  await putAccount(a);
  return c.n >= CODE_TRIES ? 'Too many wrong codes: send a new one.' : 'That code isn\'t right.';
}
async function passRight(a, pass) {
  const h = Buffer.from(await hashPass(String(pass || '').slice(0, 200), a.salt), 'hex'), want = Buffer.from(a.hash, 'hex');
  return h.length === want.length && crypto.timingSafeEqual(h, want);
}
/** what the account page shows of your email: hidden, verified or not; a code on its way */
function mailOf(a) {
  const c = a.ecode && Date.now() < a.ecode.exp && a.ecode.n < CODE_TRIES ? a.ecode : null;
  return { email: a.email && a.email.addr ? { m: maskMail(a.email.addr), ok: a.email.ok ? 1 : 0 } : null, can: canMail() ? 1 : 0,
    pend: c ? { why: c.why, to: maskMail(c.addr), again: Math.max(0, c.at + CODE_GAP - Date.now()) } : null };
}

/** /api/<name> for friends, profiles, private servers and gifts: (me: the logged-in account, m: the
    request) -> the answer. Only 'profile' and 'search' work logged out */
/* The Avatar Editor (their ask, 2026-12-17: the website's, as Roblox's; not in the game any more): your look is kept on
   your account (a.look: colours, a face, a hat, glasses) and goes into your save too, so every copy of it agrees. Your game,
   if it's open, wears it at once (net.js 'look'), and everyone in its server sees it. Characters: looks you saved, by name,
   to wear again (a.outfits, 30 at most) */
const OUTFIT_MAX = 30;
const lookOf = a => cleanColors(a.look || (a.data && typeof a.data === 'object' ? a.data : {}));
const outfitsOf = a => (Array.isArray(a.outfits) ? a.outfits : []).map(o => ({ id: o.id, name: o.name, look: cleanColors(o.look), at: o.at || 0 }));
function lookSet(a, look) {
  a.look = look;
  if (a.data && typeof a.data === 'object') Object.assign(a.data, look);
  for (const o of online.get(a.key) || []) {
    o.look = look; o.colors = look;
    o.conn.send({ t: 'look', look });
    if (o.room) toRoom(o.room, Object.assign({ t: 'me' }, info(o)));
  }
}
const SOCIAL = {
  // ---- the Avatar Editor (/my/avatar: game/siteavatar.js)
  /** your look and your Characters */
  async look(me) { return { ok: true, look: lookOf(me), outfits: outfitsOf(me) }; },
  /** a new look ({look}) */
  async lookset(me, m) {
    if (limited('acct:' + me.key, 'look', 240, 600000)) return no('Too many changes at once: wait a moment.', 429);
    const look = cleanColors(m.look);
    lookSet(me, look);
    await putAccount(me);
    return { ok: true, look };
  },
  /** a Character: this look by a name ({name, look}; with {id}: that one changed) */
  async outfitsave(me, m) {
    const name = String(m.name == null ? '' : m.name).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) return no('Name it first.');
    if (limited('acct:' + me.key, 'outfit', 60, 600000)) return no('Too many changes at once: wait a moment.', 429);
    const list = outfitsOf(me), look = cleanColors(m.look), id = typeof m.id === 'string' ? m.id : null;
    const old = id ? list.find(o => o.id === id) : null;
    if (old) { old.name = name; old.look = look; old.at = Date.now(); }
    else {
      if (list.length >= OUTFIT_MAX) return no(`You have ${OUTFIT_MAX} Characters: delete one first.`);
      list.unshift({ id: crypto.randomBytes(5).toString('hex'), name, look, at: Date.now() });
    }
    me.outfits = list;
    await putAccount(me);
    return { ok: true, outfits: list };
  },
  async outfitdel(me, m) {
    me.outfits = outfitsOf(me).filter(o => o.id !== m.id);
    await putAccount(me);
    return { ok: true, outfits: me.outfits };
  },
  // ---- Create (their ask, 2026-12-17: the Map Studio and Maps for Each Mode are the website's): the Owner and admins
  /** the maps: the game's own, every draft (who's editing it now), what's published, when each picture was drawn */
  async maps(me) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    return { ok: true, built: BUILT_MAPS, drafts: sdIdxOut(),
      live: cmapList, pics: mpicIdx, owner: roleOf(me) === 'owner' };
  },
  /** a map's history ({id}) */
  async maphist(me, m) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
    if (!id) return no('No such map.');
    const sd = await sdLoad(id);
    if (sd && !sd.members.size) sdLater(sd);
    return { ok: true, id, log: sd ? sd.d.log || [] : [], made: sd ? sd.d.made || null : null, base: sd ? sd.d.base || null : null };
  },
  /** a map's draft put back to how it was at its history's entry ({id, i}: sdRestore); anyone with it open sees it at once */
  async maprestore(me, m) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
    const s = id && await sdLoad(id);
    if (!s) return no('No such map.');
    const err = await sdRestore(s, m.i | 0, shownName(me));
    if (!s.members.size) { if (s.saveT) sdSave(s, true); sdLater(s); }
    return err ? no(err) : { ok: true, log: s.d.log || [] };
  },
  /** a map's draft put back to the game's own map it was made from ({id}: History's Original row; their ask, 2026-12-21).
      need: 'studio': no copy of that map here yet, so the website opens the Studio to do it there */
  async maporig(me, m) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    const id = typeof m.id === 'string' && SD_ID.test(m.id) ? m.id : null;
    const s = id && await sdLoad(id);
    if (!s) return no('No such map.');
    if (!s.d.base) return no('This map wasn\'t made from one of the game\'s own maps.');
    if (limited('a:' + me.id, 'sdorig', 6, 60000)) return no('Wait a moment before restoring again.');
    const o = await sdOrigGet(s.d.base);
    if (!o) { if (!s.members.size) sdLater(s); return { ok: false, need: 'studio' }; }
    sdOrigApply(s, o.items, o.meta, shownName(me));
    if (!s.members.size) { if (s.saveT) sdSave(s, true); sdLater(s); }
    return { ok: true, log: s.d.log || [] };
  },
  /** a published map out of the game ({id}; a game's own map: the original back) */
  async mapunpub(me, m) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    await sdUnpublish(asPlayer(me), m);
    return { ok: true };
  },
  /** the Owner: a map gone for good, draft and all ({id}) */
  async mapdel(me, m) {
    if (roleOf(me) !== 'owner') return no('Only the Owner can delete maps.', 403);
    await sdDelete(asPlayer(me), m);
    return { ok: true };
  },
  /** Maps for Each Mode: the lists (m; null or a mode not in it: def's), the modes, every map */
  async modemaps(me) {
    if (!roleOf(me)) return no('Maps for Each Mode is for the Owner and admins.', 403);
    return { ok: true, m: modeMaps, def: MODE_DEFAULTS, modes: MODE_KEYS, built: BUILT_MAPS, live: cmapList, pics: mpicIdx };
  },
  async modemapsset(me, m) {
    if (!roleOf(me)) return no('Maps for Each Mode is for the Owner and admins.', 403);
    modeMapsSet(m.m, shownName(me));
    return { ok: true, m: modeMaps };
  },
  /** a private server's link ({code}), for the website's /share page (a link opens the website
      first, their ask 2026-12-10): its name, its owner, and whether it's open. No login needed */
  async psinfo(me, m, req, ip) {
    if (limited(ip, 'psinfo', 60, 60000)) return no('Too many requests: wait a moment.', 429);
    const code = typeof m.code === 'string' && /^[0-9a-f]{32}$/.test(m.code) ? m.code : null;
    const c = code ? await Store.get('pscode:' + code) : null, owner = c && c.k ? await getAccount(c.k) : null;
    if (!owner || !owner.ps || owner.ps.code !== code) return no('That private server link doesn\'t work any more: ask for a new one.', 404);
    return { ok: true, name: owner.ps.name, on: !!owner.ps.on, owner: cardOf(owner) };
  },
  /** party invites waiting for you on the website (partyWebInvite): who, when, how long they last, whether they're playing */
  async invites(me) {
    const box = webInv.get(me.key), now = Date.now(), l = [];
    if (box) for (const [fk, inv] of [...box]) {
      if (now > inv.until) { box.delete(fk); continue; }
      let on = false;
      for (const o of online.get(fk) || []) if (o.room) { on = true; break; }
      l.push({ n: inv.n, dn: inv.dn, id: inv.id, c: inv.c, lv: inv.lv, pic: inv.pic, at: inv.at, ms: inv.until - now, on });
    }
    if (box && !box.size) webInv.delete(me.key);
    return { ok: true, l: l.sort((a, b) => b.at - a.at) };
  },
  /** no to one ({n}: who sent it): it goes, and they hear (their game: 'declined') */
  async invno(me, m) {
    const fk = typeof m.n === 'string' ? m.n.toLowerCase() : '', box = webInv.get(me.key);
    if (box && box.delete(fk)) {
      if (!box.size) webInv.delete(me.key);
      for (const o of online.get(fk) || []) o.conn.send({ t: 'pinvs', id: 0, u: me.name, st: 'no' });
    }
    return { ok: true };
  },
  /** your friends (and where they are), friend requests both ways, who you blocked, your privacy */
  async friends(me) {
    const s = soc(me);
    const [f, i, o, b] = await Promise.all([cards(s.f, e => ({ at: e.at, on: whereIs(e.k) })), cards(s.i, e => ({ at: e.at })),
      cards(s.o, e => ({ at: e.at })), cards(s.b.map(k => ({ k })))]);
    return { ok: true, me: cardOf(me), f, i, o, b, pr: s.pr, max: MAX_FRIENDS, ps: me.ps ? { name: me.ps.name, on: !!me.ps.on } : null,
      gifts: Array.isArray(me.gifts) ? me.gifts.length : 0 };
  },
  /** a profile page ({name}: their username, or {id}: their User ID): anyone's; where they are only
      to their friends and themselves */
  async profile(me, m) {
    const byNum = m.id !== undefined && m.id !== null, t = byNum ? await byId(m.id) : await byName(m.name);
    if (!t) return no(byNum ? 'No player has that User ID.' : 'No player has that username.', 404);
    const rel = relOf(me, t), ts = soc(t), card = cardOf(t, true);
    card.seen = await seenOf(t);
    const r = { ok: true, card, rel, nf: ts.f.length, fr: await cards(ts.f.slice(-9).reverse()),
      on: rel === 'self' || rel === 'friend' ? whereIs(t.key) : undefined, me: me ? me.name : null };
    // (to an admin: your role and theirs, whether you can kick and ban them, whether they're in the game
    // (Kick), and the ban they have now (change it, lift it))
    const mr = roleOf(me);
    if (mr) {
      await bansLoad().catch(() => null);
      const b = banOn(t.key, null);
      r.mod = { me: mr, r: roleOf(t), can: canModerate(me, t), ing: online.has(t.key), ban: b ? banView(b) : null };
    }
    return r;
  },
  /** a friend request ({name}); they had asked you: friends now */
  async freq(me, m) {
    const t = await byName(m.name);
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key) return no('That\'s you!');
    const sm = soc(me), st = soc(t);
    if (inList(sm.f, t.key)) return { ok: true, rel: 'friend' };
    if (sm.b.includes(t.key)) return no('You blocked ' + t.name + ': unblock them first.');
    if (inList(sm.i, t.key)) return befriend(me, t);
    if (inList(sm.o, t.key)) return { ok: true, rel: 'out' };
    if (st.b.includes(me.key) || !st.pr.req) return no('You can\'t send ' + t.name + ' a friend request.');
    if (sm.f.length >= MAX_FRIENDS) return no('You have 200 friends: the most anyone can have.');
    if (st.f.length >= MAX_FRIENDS) return no(t.name + ' has the most friends anyone can have.');
    if (sm.o.length >= MAX_REQS) return no('You have too many friend requests waiting for an answer.');
    if (st.i.length >= MAX_REQS) return no(t.name + ' has too many friend requests waiting.');
    if (limited('acct:' + me.key, 'freq', 60, 3600000)) return no('That\'s a lot of friend requests: try again later.', 429);
    const at = Date.now();
    sm.o.push({ k: t.key, at }); st.i.push({ k: me.key, at });
    await putAccount(me); await putAccount(t);
    poke(t.key, { note: 'req', from: me.name, dn: shownName(me) }); poke(me.key);
    return { ok: true, rel: 'out' };
  },
  async facc(me, m) {
    const t = await byName(m.name);
    if (!t || !inList(soc(me).i, t.key)) return no('That friend request isn\'t there any more.');
    return befriend(me, t);
  },
  /** decline a request ({name}), or every one ({all: 1}) */
  async fdec(me, m) {
    const s = soc(me), keys = m.all ? s.i.map(e => e.k) : [String(m.name || '').toLowerCase()];
    for (const k of keys) {
      if (!outList(s.i, k)) continue;
      const t = await getAccount(k).catch(() => null);
      if (t && outList(soc(t).o, me.key)) { await putAccount(t); poke(t.key); }
    }
    await putAccount(me); poke(me.key);
    return { ok: true, rel: 'none' };
  },
  /** unfriend them, or take back your request ({name}) */
  async fdel(me, m) {
    const t = await byName(m.name);
    if (!t) return no('No player has that username.', 404);
    const sm = soc(me), st = soc(t);
    let gone = false;
    for (const [l, k] of [[sm.f, t.key], [st.f, me.key], [sm.o, t.key], [st.i, me.key]]) if (outList(l, k)) gone = true;
    if (gone) { await putAccount(me); await putAccount(t); poke(t.key); poke(me.key); }
    return { ok: true, rel: 'none' };
  },
  /** block ({name, on: 1}: ends a friendship and its requests) or unblock ({on: 0}) */
  async block(me, m) {
    const t = await byName(m.name);
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key) return no('That\'s you!');
    const sm = soc(me), st = soc(t), i = sm.b.indexOf(t.key);
    if (m.on) {
      if (i < 0) { if (sm.b.length >= MAX_BLOCKS) return no('You\'ve blocked as many players as you can.'); sm.b.push(t.key); }
      for (const [l, k] of [[sm.f, t.key], [st.f, me.key], [sm.o, t.key], [st.i, me.key], [sm.i, t.key], [st.o, me.key]]) outList(l, k);
      if (me.ps) me.ps.mem = me.ps.mem.filter(k => k !== t.key);
      if (Array.isArray(t.psIn)) t.psIn = t.psIn.filter(k => k !== me.key);
      await putAccount(t); poke(t.key);
    } else if (i >= 0) sm.b.splice(i, 1);
    await putAccount(me); poke(me.key);
    return { ok: true, rel: m.on ? 'blocked' : 'none' };
  },
  /** your profile's About ({text}) */
  async about(me, m) {
    me.about = String(m.text || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 300);
    await putAccount(me);
    return { ok: true, ab: me.about };
  },
  /** a new Display Name ({dn}): once every DN_DAYS days, as Roblox's (the first change after signing
      up any time). Everyone in your server sees it at once. Answers who you are now (whoOf) */
  async dname(me, m) {
    const dn = String(m.dn || '').trim().replace(/\s+/g, ' '), e = badDisplayName(dn);
    if (e) return no(e);
    if (dn === shownName(me)) return Object.assign({ ok: true }, whoOf(me));
    const next = whoOf(me).dnNext;
    if (next > Date.now()) return Object.assign(no(`You can change your display name once every ${DN_DAYS} days.`), { dnNext: next });
    const was = shownName(me);
    me.dn = dn; me.dnAt = Date.now();
    await putAccount(me);
    indexAccount(me, was);
    log(`${me.name} (User ID ${me.id}) is now shown as ${dn}`);
    for (const p of online.get(me.key) || []) {
      p.dn = p.want = dn;
      if (p.room) { p.name = uniqueName(p.room, dn, p); toRoom(p.room, Object.assign({ t: 'me' }, info(p))); }
    }
    return Object.assign({ ok: true }, whoOf(me));
  },
  /** who may send you friend requests (req: 1 anyone, 0 nobody) and join you (join: 1 your friends, 0 nobody) */
  async priv(me, m) {
    const pr = soc(me).pr;
    if (m.req !== undefined) pr.req = m.req ? 1 : 0;
    if (m.join !== undefined) pr.join = m.join ? 1 : 0;
    await putAccount(me);
    return { ok: true, pr };
  },
  /** the website's account page */
  async acct(me) {
    const d = me.data && typeof me.data === 'object' ? me.data : {}, card = cardOf(me, true);
    card.seen = await seenOf(me);
    return Object.assign({ ok: true, card, cubes: count(d.cubes), paid: paidOf(me), pr: soc(me).pr, theme: me.theme || null, role: roleOf(me) }, mailOf(me), walletInfo(me));
  },
  /** the website's look ({theme}: 'system', the default, 'dark' or 'light'; Roblox's Account Info has it) */
  async theme(me, m) {
    me.theme = ['system', 'dark', 'light'].includes(m.theme) ? m.theme : 'system';
    await putAccount(me);
    return { ok: true, theme: me.theme };
  },
  /** players by how their username or display name starts ({q}; n: how many, 30 at most): the
      website's search bar (their ask, 2026-12-09, Roblox's). Exact username first, then usernames,
      then display names, shortest first. Where they are: only your friends' */
  async search(me, m, req, ip) {
    const q = String(m.q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 20);
    if (!q || !/^[a-z0-9_ ]+$/.test(q)) return { ok: true, q, res: [] };
    if (limited(ip, 'search', 120, 60000)) return no('Too many searches: wait a moment.', 429);
    const n = Math.max(1, Math.min(30, m.n | 0 || 30)), keys = [];
    const add = k => { if (k && !keys.includes(k)) keys.push(k); };
    const flat = q.replace(/ /g, '');
    if (/^\w{3,20}$/.test(flat) && await getAccount(flat).catch(() => null)) add(flat);
    const [byN, byD] = await Promise.all([Store.zpre('ix:name', flat, n * 2).catch(() => []), Store.zpre('ix:dn', q, n * 2).catch(() => [])]);
    byN.map(String).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).forEach(add);
    byD.map(s => String(s).split('\u0001')).sort((a, b) => a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1)).forEach(x => add(x[1]));
    const res = await cards(keys.slice(0, n).map(k => ({ k })), (e, a) => {
      const rel = relOf(me, a);
      return { fr: rel === 'friend' ? 1 : 0, on: rel === 'friend' || rel === 'self' ? whereIs(a.key) : undefined };
    });
    return { ok: true, q, res };
  },
  /** add your email, or change it ({addr}; a verified one needs your password, {old}): a code goes to it */
  async email(me, m, req, ip) {
    const addr = String(m.addr || '').trim().toLowerCase();
    if (!goodMail(addr)) return no('That doesn\'t look like an email address.');
    if (me.email && me.email.ok) {
      if (addr === me.email.addr) return no('That\'s your email already.');
      if (limited(ip, 'login', 15, 300000)) return no('Too many tries: wait a few minutes.', 429);
      if (!await passRight(me, m.old)) return no('Your password isn\'t right.', 403);       // (not 401: that's "logged out")
    }
    const e = await mailCode(me, 'link', addr, ip);
    if (e) return no(e);
    return Object.assign({ ok: true }, mailOf(me));
  },
  /** the code from that email ({code}): the email is yours, verified */
  async emailok(me, m) {
    const e = await codeWrong(me, 'link', m.code);
    if (e) return no(e);
    const old = me.email && me.email.ok ? me.email.addr : null;
    me.email = { addr: me.ecode.addr, ok: 1, at: Date.now() };
    delete me.ecode;
    await putAccount(me);
    log(`${me.name} verified an email`);
    if (old && old !== me.email.addr) {       // (the old address hears of it, as Roblox's does)
      sendMail(old, 'Your Blox Arena email was changed', `The email of your Blox Arena account ${me.name} was just changed to ${maskMail(me.email.addr)}. If that wasn't you, log in and change your password right away.`,
        `<div style="font:16px/1.5 Arial,sans-serif;color:#1b1f27"><p>The email of your Blox Arena account <b>${me.name}</b> was just changed to ${maskMail(me.email.addr)}.</p><p>If that wasn't you, log in and change your password right away.</p></div>`)
        .catch(err => log('email: ' + err.message));
    }
    return Object.assign({ ok: true }, mailOf(me));
  },
  /** a code to change your password ({old}: the password now), sent to your verified email */
  async passcode(me, m, req, ip) {
    if (!me.email || !me.email.ok) return no('Add and verify an email first.', 403);
    if (limited(ip, 'login', 15, 300000)) return no('Too many tries: wait a few minutes.', 429);
    if (!await passRight(me, m.old)) return no('Your current password isn\'t right.', 403);
    const e = await mailCode(me, 'pass', me.email.addr, ip);
    if (e) return no(e);
    return Object.assign({ ok: true }, mailOf(me));
  },
  /** a new password ({old, pass, code}): only with a verified email, and the code just sent to it */
  async pass(me, m, req, ip) {
    if (!me.email || !me.email.ok) return no('Add and verify an email first: then you can change your password.', 403);
    if (limited(ip, 'login', 15, 300000)) return no('Too many tries: wait a few minutes.', 429);
    if (!await passRight(me, m.old)) return no('Your current password isn\'t right.', 403);
    const e = badPass(String(m.pass || ''), me.name);
    if (e) return no(e);
    const ce = await codeWrong(me, 'pass', m.code);
    if (ce) return no(ce);
    delete me.ecode;
    me.salt = crypto.randomBytes(16).toString('hex'); me.hash = await hashPass(String(m.pass), me.salt);
    await putAccount(me);
    log(`${me.name} changed their password`);
    sendMail(me.email.addr, 'Your Blox Arena password was changed', 'The password of your Blox Arena account ' + me.name + ' was just changed. If that wasn\'t you, change it again right away.',
      `<div style="font:16px/1.5 Arial,sans-serif;color:#1b1f27"><p>The password of your Blox Arena account <b>${me.name}</b> was just changed.</p><p>If that wasn't you, change it again right away.</p></div>`)
      .catch(err => log('email: ' + err.message));
    return { ok: true };
  },
  /** your private server (or none) and the ones you can join: those you're a member of, and your
      friends' that let their friends in */
  async ps(me, m, req) {
    const can = [], had = new Set([me.key]);
    const add = (a, why) => {
      if (!a || !a.ps || !a.ps.on || had.has(a.key) || soc(a).b.includes(me.key) || (why === 'friend' && !a.ps.fr)) return;
      had.add(a.key);
      const r = psRooms.get(a.key);
      can.push({ owner: a.name, oid: a.id || 0, odn: shownName(a), name: a.ps.name, n: r ? r.players.size : 0, why, c: cardOf(a).c, pic: a.pic ? a.pic.at : 0 });
    };
    const mem = await Promise.all((Array.isArray(me.psIn) ? me.psIn : []).slice(-100).map(k => getAccount(k).catch(() => null)));
    for (const a of mem) if (a && a.ps && a.ps.mem.includes(me.key)) add(a, 'member');
    const fr = await Promise.all(soc(me).f.map(e => getAccount(e.k).catch(() => null)));
    for (const a of fr) add(a, 'friend');
    can.sort((x, y) => y.n - x.n || x.owner.localeCompare(y.owner));
    return { ok: true, mine: me.ps ? await psInfo(me, req) : null, can };
  },
  /** make your private server ({name}) */
  async psmake(me, m, req) {
    if (!me.ps) { me.ps = { name: psName(m.name) || me.name + '\'s server', on: true, fr: true, mem: [], code: null, at: Date.now() }; await putAccount(me); log(`${me.name} made a private server`); }
    return SOCIAL.ps(me, m, req);
  },
  /** change it: {name}, {on} (Allow Joining; off: its link stops working), {fr} (Friends Allowed) */
  async psset(me, m, req) {
    const ps = me.ps;
    if (!ps) return no('You don\'t have a private server yet.');
    if (m.name !== undefined) { const n = psName(m.name); if (!n) return no('Give it a name.'); ps.name = n; const r = psRooms.get(me.key); if (r) r.psName = n; }
    if (m.on !== undefined) { ps.on = !!m.on; if (!ps.on && ps.code) { await Store.del('pscode:' + ps.code); ps.code = null; } }
    if (m.fr !== undefined) ps.fr = !!m.fr;
    await putAccount(me);
    return SOCIAL.ps(me, m, req);
  },
  /** let someone in ({name}) */
  async psadd(me, m, req) {
    const ps = me.ps;
    if (!ps) return no('You don\'t have a private server yet.');
    const t = await byName(m.name);
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key) return no('It\'s your server: you can always join it.');
    if (soc(me).b.includes(t.key) || soc(t).b.includes(me.key)) return no('You can\'t add ' + t.name + '.');
    if (!ps.mem.includes(t.key)) {
      if (ps.mem.length >= MAX_MEMBERS) return no('A private server can have 50 members at most.');
      ps.mem.push(t.key);
      if (!Array.isArray(t.psIn)) t.psIn = [];
      if (!t.psIn.includes(me.key)) { t.psIn.push(me.key); if (t.psIn.length > 200) t.psIn.shift(); }
      await putAccount(t); await putAccount(me);
      poke(t.key, { note: 'ps', from: me.name, dn: shownName(me) });
    }
    return SOCIAL.ps(me, m, req);
  },
  /** take someone off the members ({name}) */
  async psdel(me, m, req) {
    const ps = me.ps;
    if (!ps) return no('You don\'t have a private server yet.');
    const k = String(m.name || '').toLowerCase(), i = ps.mem.indexOf(k);
    if (i >= 0) {
      ps.mem.splice(i, 1);
      const t = await getAccount(k).catch(() => null);
      if (t && Array.isArray(t.psIn)) { t.psIn = t.psIn.filter(x => x !== me.key); await putAccount(t); poke(t.key); }
      await putAccount(me);
    }
    return SOCIAL.ps(me, m, req);
  },
  /** Generate: a new link (the old one stops working) */
  async pslink(me, m, req) {
    const ps = me.ps;
    if (!ps) return no('You don\'t have a private server yet.');
    if (!ps.on) return no('Turn Allow Joining on first.');
    if (limited('acct:' + me.key, 'pslink', 30, 3600000)) return no('That\'s a lot of new links: try again later.', 429);
    if (ps.code) await Store.del('pscode:' + ps.code);
    ps.code = crypto.randomBytes(16).toString('hex');
    await Store.set('pscode:' + ps.code, { k: me.key });
    await putAccount(me);
    return SOCIAL.ps(me, m, req);
  },
  /** send cubes ({name, cubes}): cubes only (their ask, 2026-12-13: a wrap given as a gift skipped the
      Daily Shop and the Wrap Boxes). Yours come out of your own cubes, to a friend (your game takes
      them too once this says ok); the Owner's are made for them, to anyone, the Owner too (their ask,
      2026-12-14: "make the owner be able to give owner himself cubes"). They go into the other game when
      it's next in (gifts, giftok) */
  async gift(me, m) {
    const t = await byName(m.name), n = Math.floor(+m.cubes), own = roleOf(me) === 'owner';
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key && !own) return no('That\'s you!');
    if (!(n >= 1 && n <= (own ? GIFT_MAX_OWNER : GIFT_MAX))) return no(`Send 1 to ${(own ? GIFT_MAX_OWNER : GIFT_MAX).toLocaleString('en-US')} cubes.`);
    const ts = soc(t), d = me.data && typeof me.data === 'object' ? me.data : null;
    if (!own) {
      if (!inList(soc(me).f, t.key)) return no('You can only send gifts to your friends.');
      // (blocked you, or Receive Gifts off in their Settings: their save says it)
      if (ts.b.includes(me.key) || (t.data && t.data.recvGifts === false)) return no(t.name + ' isn\'t taking gifts.');
      if (!d || count(d.cubes) < n) return no('You don\'t have that many cubes.');
    }
    if (!Array.isArray(t.gifts)) t.gifts = [];
    if (t.gifts.length >= MAX_GIFTS) return no(t.name + ' has too many gifts waiting to be opened.');
    if (!own && limited('acct:' + me.key, 'gift', 20, 86400000)) return no('That\'s enough gifts for today: try again tomorrow.', 429);
    t.gifts.push({ id: crypto.randomBytes(6).toString('hex'), from: me.name, dn: shownName(me), cubes: n, at: Date.now() });
    await putAccount(t);
    if (!own) { d.cubes = count(d.cubes) - n; await putAccount(me); }     // (the server's copy of your save too, till your game's next one)
    poke(t.key, { note: 'gift', from: me.name, dn: shownName(me), cubes: n });
    log(`gift: ${me.name} -> ${t.name}: ${n} cubes${own ? ' (from the Owner)' : ''}`);
    return { ok: true, cubes: n };
  },
  /** the Owner's Send Credit ({name, c}: in cents): made for them, straight onto their account's Credit with a line in
      its history (their ask, 2026-12-14: "be able to give credit (only owner can, same as cube)"). Only the Owner;
      to anyone. An account still holds at most CREDIT_MAX, as with Credit that's paid for */
  async giftcredit(me, m) {
    if (roleOf(me) !== 'owner') return no('Only the Owner can send Credit.', 403);
    if (!creditOn()) return no('Credit isn\'t switched on for this server.', 503);
    const t = await byName(m.name), c = Math.round(+m.c);
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key) return no('Yours has no end already.');
    if (!(c >= 1 && c <= CREDIT_MAX)) return no(`Send ${usd(1)} to ${usd(CREDIT_MAX)}.`);
    if (creditOf(t) + c > CREDIT_MAX) return no(`An account holds at most ${usd(CREDIT_MAX)} of Credit, and ${shownName(t)} has ${usd(creditOf(t))}.`);
    walletAdd(t, c, 'gift');
    await putAccount(t);
    poke(t.key, { note: 'credit', from: me.name, dn: shownName(me), c });
    log(`gift: ${me.name} -> ${t.name}: ${usd(c)} of Credit (from the Owner, ${usd(creditOf(t))} now)`);
    return { ok: true, c, has: creditOf(t) };
  },
  // ---- the Owner's and admins' (see roleOf)
  /** an admin's kick ({name} or {pid}, why): out of the game with its reason; they can come back */
  async kick(me, m) {
    const t = await modTarget(me, m);
    if (t.err) return t.err;
    if (!t.ps.length) return no(t.who.dn + ' isn\'t in the game.');
    const why = cleanWhy(m.why);
    for (const o of t.ps) sendOut(o, kickMsg(why));
    log(`kick: ${me.name} kicked ${t.who.n || t.who.dn + ' (a guest)'}${why ? ': ' + why : ''}`);
    return { ok: true };
  },
  /** an admin's ban ({name} or {pid}, why, dur: seconds, 0 for good): out of the game, and kept out */
  async ban(me, m) {
    const t = await modTarget(me, m);
    if (t.err) return t.err;
    const len = banLen(m.dur);
    if (len === null) return no('That ban length doesn\'t work.');
    if (!t.a && !t.dev.length) return no('That guest\'s game can\'t be told apart from others: kick them instead.');
    const d = await bansLoad(true), now = Date.now();
    const had = d.list.find(b => banLive(b, now) && (t.a ? b.k === t.a.key : b.dev.some(x => t.dev.includes(x))));
    if (had) return no(t.who.dn + ' is banned already: change that ban in the Bans list.');
    const b = { id: d.n++, k: t.who.k, n: t.who.n, dn: t.who.dn, uid: t.who.uid, dev: t.dev.slice(0, 10), by: me.name, byDn: shownName(me),
      why: cleanWhy(m.why), at: now, until: len ? now + len : 0, ed: [] };
    d.list.push(b);
    await bansSave();
    for (const o of t.ps) sendOut(o, banMsg(b));
    log(`ban: ${me.name} banned ${b.n || b.dn + ' (a guest)'} ${b.until ? 'until ' + new Date(b.until).toISOString() : 'for good'}${b.why ? ': ' + b.why : ''}`);
    return { ok: true, ban: banView(b) };
  },
  /** an admin changes a ban ({id}; dur: its new length in seconds from when it started, 0: for good;
      why: its new reason, if given). A length that's over already ends it now */
  async banedit(me, m) {
    if (!roleOf(me)) return no('Only admins can do that.', 403);
    const d = await bansLoad(true), b = d.list.find(x => x.id === Math.floor(+m.id));
    if (!b || !banLive(b)) return no('That ban is over already.', 404);
    const a = b.k ? await getAccount(b.k) : null;
    if (a && !canModerate(me, a)) return no('Only the Owner can change that ban.', 403);
    const len = banLen(m.dur);
    if (len === null) return no('That ban length doesn\'t work.');
    const now = Date.now(), until = len ? b.at + len : 0;
    b.ed.push({ by: me.name, byDn: shownName(me), at: now, was: b.until, until });
    if (b.ed.length > 20) b.ed.splice(0, b.ed.length - 20);
    b.until = until && until <= now ? now : until;
    if (m.why !== undefined) b.why = cleanWhy(m.why);
    await bansSave();
    log(`ban: ${me.name} changed ${b.n || b.dn}'s ban: ${!b.until ? 'for good' : b.until <= now ? 'over now' : 'until ' + new Date(b.until).toISOString()}`);
    return { ok: true, ban: banView(b) };
  },
  /** an admin lifts a ban ({id}) */
  async unban(me, m) {
    if (!roleOf(me)) return no('Only admins can do that.', 403);
    const d = await bansLoad(true), b = d.list.find(x => x.id === Math.floor(+m.id));
    if (!b || !banLive(b)) return no('That ban is over already.', 404);
    const a = b.k ? await getAccount(b.k) : null;
    if (a && !canModerate(me, a)) return no('Only the Owner can lift that ban.', 403);
    b.off = { by: me.name, byDn: shownName(me), at: Date.now() };
    await bansSave();
    log(`ban: ${me.name} lifted ${b.n || b.dn}'s ban`);
    return { ok: true, ban: banView(b) };
  },
  /** every admin's list of bans: the ones on now, then the latest ones over (ended, or lifted) */
  async bans(me) {
    if (!roleOf(me)) return no('Only admins can see the bans.', 403);
    const d = await bansLoad(true), now = Date.now(), on = [], past = [];
    for (const b of d.list) (banLive(b, now) ? on : past).push(banView(b));
    return { ok: true, on: on.reverse(), past: past.reverse().slice(0, 100), now, me: roleOf(me) };
  },
  /** the reports (the website's /reports): the open ones, newest first, then the latest done */
  async reports(me) {
    if (!roleOf(me)) return no('Only the Owner and admins can read reports.', 403);
    const d = await reportsLoad(true), open = [], done = [];
    for (const r of d.list) (r.done ? done : open).push(r);
    return { ok: true, open: open.reverse(), done: done.reverse().slice(0, 150), why: REPORT_WHY };
  },
  /** a report dealt with ({id}), or open again ({id, back: 1}) */
  async reportdone(me, m) {
    if (!roleOf(me)) return no('Only the Owner and admins can do that.', 403);
    const d = await reportsLoad(true), r = d.list.find(x => x.id === Math.floor(+m.id));
    if (!r) return no('That report is gone.', 404);
    r.done = m.back ? null : { by: me.name, byDn: shownName(me), at: Date.now() };
    await reportsSave();
    return { ok: true, done: r.done };
  },
  /** the Owner makes an account an admin, or takes it back ({name, on}). Their games hear at once */
  async setadmin(me, m) {
    if (roleOf(me) !== 'owner') return no('Only the Owner can do that.', 403);
    const t = await byName(m.name);
    if (!t) return no('No player has that username.', 404);
    if (t.key === me.key) return no('That\'s you!');
    if (m.on) t.admin = true; else delete t.admin;
    await putAccount(t);
    for (const o of online.get(t.key) || []) {
      o.role = roleOf(t);
      if (!o.role) o.god = o.ohko = false;                  // (an admin's switches go with it: 'adm')
      o.conn.send({ t: 'soc', role: o.role, note: o.role ? 'admin' : 'unadmin', from: me.name, dn: shownName(me) });
      if (o.room) toRoom(o.room, Object.assign({ t: 'me' }, info(o)));
    }
    log(`admin: ${me.name} ${m.on ? 'made' : 'took back'} ${t.name}${m.on ? ' an admin' : '\'s admin'}`);
    return { ok: true, role: roleOf(t) };
  },
  /** gifts waiting for you */
  async gifts(me) { return { ok: true, gifts: Array.isArray(me.gifts) ? me.gifts : [] }; },
  /** your game has put them in your save ({ids}): they go */
  async giftok(me, m) {
    const ids = Array.isArray(m.ids) ? m.ids.slice(0, 100).map(String) : [];
    if (Array.isArray(me.gifts) && ids.length) { me.gifts = me.gifts.filter(g => !ids.includes(g.id)); await putAccount(me); }
    return { ok: true };
  },
  /** your avatar's pictures for the website ({head, body}: PNG data URLs that the game drew) */
  /** a picture uploaded in the Map Studio (their ask, 2026-12-21: "add Textures ... so I can upload my own textures"):
      { d: a PNG, JPEG or WebP data URL (the Studio makes it at most 1024 pixels a side), n: its name }. Kept by what's in it
      (its id: the first 16 of its SHA-1), so the same picture twice is one; a Texture's, Decal's or ImageLabel's Image */
  async texup(me, m) {
    if (!roleOf(me)) return no('Uploading textures is for the Owner and admins.', 403);
    const mt = typeof m.d === 'string' ? /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(m.d) : null;
    if (!mt) return no('That isn\'t a PNG, JPEG or WebP picture.');
    const buf = Buffer.from(mt[2], 'base64');
    if (!buf.length || buf.length > TEX_MAX) return no(`A texture can be at most ${TEX_MAX >> 10} KB.`);
    const magic = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46] }[mt[1]];
    if (!magic.every((b, i) => buf[i] === b) || (mt[1] === 'webp' && buf.toString('latin1', 8, 12) !== 'WEBP')) return no('That picture is damaged.');
    if (limited('acct:' + me.key, 'texup', 60, 3600000)) return no('Too many uploads: try again later.', 429);
    const id = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16), at = Date.now();
    const n = (typeof m.n === 'string' ? m.n.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, '').trim().slice(0, 40) : '') || 'Texture';
    const w = Math.max(0, Math.min(4096, m.w | 0)), h = Math.max(0, Math.min(4096, m.h | 0));
    if (!texIdx.some(e => e.id === id)) {
      await Store.set('tex:' + id, { t: mt[1], d: mt[2], at });
      texIdx.unshift({ id, n, by: shownName(me), at, w, h });
      if (texIdx.length > TEX_LIST) for (const e of texIdx.splice(TEX_LIST)) { Store.del('tex:' + e.id).catch(() => {}); texCache.delete(e.id); }
      await Store.set('tex:idx', texIdx);
      log(`${me.name} uploaded texture ${id} (${n}, ${buf.length >> 10} KB)`);
    }
    return { ok: true, id, list: texIdx };
  },
  /** the textures uploaded (the Map Studio's) */
  async texlist(me) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    return { ok: true, list: texIdx };
  },
  /** an uploaded texture taken out of the list (its picture stays for the maps that use it) */
  async texdel(me, m) {
    if (!roleOf(me)) return no('Making maps is for the Owner and admins.', 403);
    const i = texIdx.findIndex(e => e.id === m.id);
    if (i >= 0) { texIdx.splice(i, 1); await Store.set('tex:idx', texIdx); }
    return { ok: true, list: texIdx };
  },
  async pic(me, m) {
    const good = v => typeof v === 'string' && v.length < 160000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v);
    if (!good(m.head) || !good(m.body)) return no('Bad picture.');
    if (limited('acct:' + me.key, 'pic', 30, 3600000)) return no('Too many pictures: try again later.', 429);
    const at = Date.now();
    await Store.set('pic:' + me.key, { h: m.head, b: m.body, at });
    picCache.delete(me.key);
    me.pic = { at }; await putAccount(me);
    return { ok: true, at };
  }
};

// ------------------------------------------------------------------ the website (game/site.js)
/* Roblox's website, for this game (their ask, 2026-12-09): your profile, your friends, your
   private server's page and your account. It comes first (their ask, 2026-12-10: "everytime a link
   open this should take player to the web browser first before in game", and sign up there): / is
   its front page (sign up, or your home), a shared link is /share, and PLAY opens the game at /play.
   These paths get one small page that runs game/site.js (Publish.bat only uploads index.html and
   game/*.js, so the site lives in game/). */
const SITE = /^\/(|home|signup|share|friends(\/(requests|blocked))?|private-server|account|login|search|bans|reports|users\/\d{1,12}\/profile|create(\/modes)?|my\/avatar)\/?$/;
/* a page's own files (before site.js): Create's (sitecreate.js); the Avatar Editor's, its 3D view the game's own body
   (three.js, the game's models and their animations: siteavatar.js, avatar.js) */
const SITE_OWN = {
  create: ['/game/sitecreate.js'],
  reports: ['/game/sitereports.js'],
  avatar: ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js',
    '/game/assets_data.js', '/game/anim.js', '/game/assets.js', '/game/avatar.js', '/game/siteavatar.js']
};
function sitePage(req, res) {
  const pth = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '');
  const own = /^\/create(\/modes)?$/.test(pth) ? SITE_OWN.create : pth === '/my/avatar' ? SITE_OWN.avatar : pth === '/reports' ? SITE_OWN.reports : [];
  const tags = own.map(u => `<script src="${u}${u.startsWith('/') ? '?v=' + VERSION : ''}"></script>`).join('');
  const body = Buffer.from(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Blox Arena</title><meta name="color-scheme" content="dark light">
<style>html{background:#10131a}html[data-theme=light]{background:#e9edf3}</style>
<script>try{var t=localStorage.getItem('bloxarena.theme');document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}catch(e){}</script>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&display=swap" rel="stylesheet"></head>
<body><div id="site"></div>${tags}<script src="/game/site.js?v=${VERSION}"></script></body></html>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}
/** an avatar's picture (/pic/<account>/head.png or body.png; ?v=: the upload's time, kept a week) */
const picCache = new Map();
async function picFile(req, res, key, which) {
  let e = picCache.get(key);
  if (!e) {
    e = await Store.get('pic:' + key).catch(() => null);
    if (e) { picCache.set(key, e); if (picCache.size > 200) picCache.delete(picCache.keys().next().value); }
  }
  if (!e) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end(); return; }
  const buf = Buffer.from(String(which === 'head' ? e.h : e.b).split(',')[1] || '', 'base64');
  const v = new URL(req.url, 'http://x').searchParams.get('v');
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': buf.length, 'Cache-Control': v ? 'public, max-age=604800, immutable' : 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : buf);
}

// ------------------------------------------------------------------ http + upgrade
const conns = new Set();
const server = http.createServer(handle);
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (new URL(req.url, 'http://x').pathname !== '/ws' || !key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
  if (conns.size >= MAX_CONNS || stopping) { socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const conn = new Conn(socket);
  conns.add(conn);
  const p = { id: nextId++, conn, room: null, match: null, mm: null, want: 'Guest', name: 'Guest', colors: cleanColors(), wins: 0, kills: 0, w: 0, d: null, rateT: 0, rateN: 0, chatT: 0,
    lv: 1, sk: 0, paint: null, wraps: {}, ping: 0, acct: null, uname: null, uid: null, dn: null, role: null, dev: 'pc', hello: false, moving: false, gid: null, did: null, kicked: false,
    spec: null, duel: null, duelT: 0 };     // (the match they're watching; their challenge out: { to: id, until })
  // one bad message must never take the server (and everyone's game) down
  conn.onmessage = text => { try { onMessage(p, text); } catch (e) { log(`message from ${p.name} failed: ${e.message}`); } };
  conn.max = () => (isStaff(p) ? SD_MSG : p.rb ? RB_MSG : MAX_MSG);     // (a map in the Map Studio is bigger than anything else sent; a RemoteEvent's values may be too)
  conn.onclose = () => { conns.delete(conn); if (p.studio) { sdClose(p); return; } partyLeave(p, 'gone'); sdClose(p); leave(p); setAcct(p, null); };
});

function log(s) { console.log(new Date().toTimeString().slice(0, 8) + '  ' + s); }

// The host stopping this server: Render does it once an update is running (the new server takes
// the new players first, then this one is stopped), or to restart it. Everyone is told; their
// games reconnect by themselves, to the updated server, and load the new build (net.js).
let stopping = false;
process.on('SIGTERM', () => {
  if (stopping) return;
  stopping = true;
  log(`stopping: ${conns.size} player(s) reconnect to the new server`);
  for (const c of conns) { c.send({ t: 'restart' }); c.close(1012); }
  Store.flush();
  server.close();
  setTimeout(() => process.exit(0), 800);
});

server.listen(PORT, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log(`Web Rivals server is running. Website: http://localhost:${PORT}  (the game itself: http://localhost:${PORT}/play)`);
  console.log(Store.on ? `Accounts are kept in ${Store.kind}.` : 'Accounts: no database set (UPSTASH_REDIS_REST_URL), so the games keep them in each browser.');
  if (Store.check) Store.check().then(() => log('Accounts database: connected.'),
    e => log(`Accounts database: NOT connected (${e.message}). ${DB_WHY[Store.why] || ''} (Render: the service, Environment: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.)`));
  if (payOn()) console.log('Real-money purchases are on (Stripe).');
  console.log(mailOn() ? 'Emails (account codes) go out through ' + (process.env.BREVO_API_KEY ? 'Brevo' : 'Resend') + '.'
    : 'Emails: no email service set (BREVO_API_KEY or RESEND_API_KEY, and MAIL_FROM)' + (process.env.RENDER ? ', so players can\'t verify an email or change their password yet.' : ': account codes are written here instead.'));
  setTimeout(indexAll, 3000);
  Store.get('cmap:list').then(v => { if (Array.isArray(v)) cmapList = v; if (cmapList.length) log(`Published maps: ${cmapList.length}.`); }, () => {});
  Store.get('cmap:drafts').then(v => { if (Array.isArray(v)) sdIdx = v; }, () => {});
  Store.get('cfg:modemaps').then(v => { modeMaps = cleanModeMaps(v); if (modeMaps) log('Maps for each mode: the admins\' lists.'); }, () => {});
  Store.get('tex:idx').then(v => { if (Array.isArray(v)) texIdx = v.filter(e => e && typeof e.id === 'string'); }, () => {});
  Store.get('mpic:idx').then(v => { if (v && typeof v === 'object' && !Array.isArray(v)) mpicIdx = Object.assign(v, mpicIdx); }, () => {});
  if (lan.length) console.log(`Friends on the same Wi-Fi: ${lan.map(a => `http://${a}:${PORT}`).join('  or  ')}`);
  console.log('Close this window (or press Ctrl+C) to stop it.');
  if (process.argv.includes('--open')) {
    const url = `http://localhost:${PORT}`;
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    require('child_process').exec(cmd);
  }
});
// closing the window / Ctrl+C: the accounts file is written first
for (const sig of ['SIGINT', 'SIGHUP']) process.on(sig, () => { Store.flush(); process.exit(0); });
server.on('error', e => {
  console.log(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use: is the server already running in another window?` : 'Server error: ' + e.message);
  process.exitCode = 1;
});
