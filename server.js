/* =====================================================================
   server.js — Web Rivals online. Serves the game and runs its servers
   (rooms of up to 12 players, filled like Roblox's: you join the fullest
   one that has space, or a new one opens). Players in a server see each
   other in the lobby and share one chat. The queue pads and the matches
   they start are run here too: online, a match is real players only.
   Plain Node, nothing to install.

     node server.js [port] [--open]     (port: 8080, or PORT as cloud hosts set it)

   Online for everyone: Publish.bat puts these files on GitHub, and Render
   (render.com) runs this server from there, updating it on every publish.
   ===================================================================== */
'use strict';
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), zlib = require('zlib');

const ROOT = __dirname;
const PORT = +(process.env.PORT || process.argv.slice(2).find(a => /^\d+$/.test(a)) || 8080);
const MAX_PLAYERS = 12;
const TICK_MS = 1000 / 15;          // everyone's latest position goes out 15 times a second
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
  if (p === '/') p = '/index.html';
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
      if (len > MAX_MSG) { this.close(1009); return; }
      if (b.length < at + 4 + len) return;
      const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = b.subarray(at + 4 + len);
      if (op === 8) { this.close(1000); return; }
      if (op === 9) { this.frame(10, data); continue; }               // ping -> pong
      if (op !== 0 && op !== 1) continue;                             // pong, binary: not used
      this.parts.push(data); this.partLen += len;
      if (this.partLen > MAX_MSG) { this.close(1009); return; }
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
let nextRoom = 1, nextId = 1;

/** the one asked for if it has space, else the fullest with space (as Roblox fills servers), else a new one */
function pickRoom(want) {
  const w = rooms.get(want);
  if (w && w.players.size < MAX_PLAYERS) return w;
  let best = null;
  for (const r of rooms.values()) if (r.players.size < MAX_PLAYERS && (!best || r.players.size > best.players.size)) best = r;
  if (best) return best;
  const r = { id: nextRoom++, players: new Map() };
  rooms.set(r.id, r);
  return r;
}
const cleanName = n => String(n || '').replace(/[^\w ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Guest';
const HEX = /^#[0-9a-fA-F]{6}$/;
function cleanColors(c) {
  c = c && typeof c === 'object' ? c : {};
  return { skin: HEX.test(c.skin) ? c.skin : '#f5cd30', shirt: HEX.test(c.shirt) ? c.shirt : '#2f6fdb', pants: HEX.test(c.pants) ? c.pants : '#2b3445' };
}
const count = v => Math.max(0, Math.min(1e7, Math.floor(+v) || 0));
/** a name nobody else in the room has (two tabs with the same saved guest name: "Guest12 2") */
function uniqueName(room, want, self) {
  const taken = n => [...room.players.values()].some(o => o !== self && o.name.toLowerCase() === n.toLowerCase());
  let name = want;
  for (let k = 2; taken(name); k++) name = want.slice(0, 17) + ' ' + k;
  return name;
}
const info = p => ({ id: p.id, name: p.name, colors: p.colors, wins: p.wins, kills: p.kills, w: p.w, lv: p.lv, sk: p.sk, paint: p.paint, wraps: p.wraps });
const ID = /^\w{1,16}$/;
/** level, win streak, name colour and wraps (weapon -> wrap) as a game says them: only in their shapes */
function cleanBadges(p, m) {
  p.lv = Math.max(1, Math.min(9999, Math.floor(+m.lv) || 1));
  p.sk = Math.max(0, Math.min(999, Math.floor(+m.sk) || 0));
  p.paint = typeof m.paint === 'string' && ID.test(m.paint) ? m.paint : null;
  const w = {};
  if (m.wraps && typeof m.wraps === 'object' && !Array.isArray(m.wraps)) {
    for (const k of Object.keys(m.wraps).slice(0, 16)) if (ID.test(k) && typeof m.wraps[k] === 'string' && ID.test(m.wraps[k])) w[k] = m.wraps[k];
  }
  p.wraps = w;
}
function toRoom(room, msg, except) {
  const s = JSON.stringify(msg);
  for (const o of room.players.values()) if (o !== except) o.conn.send(s);
}

function enter(p, room) {
  p.room = room;
  p.name = uniqueName(room, p.want, p);
  room.players.set(p.id, p);
  p.conn.send({ t: 'welcome', id: p.id, name: p.name, room: room.id, max: MAX_PLAYERS, v: VERSION, players: [...room.players.values()].map(info) });
  p.conn.send(padsMsg(room));
  toRoom(room, { t: 'join', p: info(p) }, p);
  log(`${p.name} joined server ${room.id} (${room.players.size}/${MAX_PLAYERS})`);
}
function leave(p) {
  const room = p.room;
  if (!room) return;
  unqueue(p);
  leaveMatch(p);
  const padded = unpad(p);
  room.players.delete(p.id);
  p.room = null;
  toRoom(room, { t: 'leave', id: p.id });
  if (padded) checkPads(room);
  log(`${p.name} left server ${room.id} (${room.players.size}/${MAX_PLAYERS})`);
  if (!room.players.size) rooms.delete(room.id);
}

// ------------------------------------------------------------------ queue pads
/* Standing on a pad, a game says so ('pad'); everyone in the server sees the same pads. When
   every pad of a station is full it starts 3 s later (someone stepping off stops it). */
const STATIONS = { '1v1': [1, 1], '2v2': [2, 2], '3v3': [3, 3], ffa: [5] };   // as QUEUE_STATIONS in game/maps.js
const START_MS = 3000;
const isStation = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(STATIONS, k);
function queueOf(room) {
  if (!room.queue) { room.queue = {}; for (const k in STATIONS) room.queue[k] = { pads: STATIONS[k].map(() => []), startAt: 0 }; }
  return room.queue;
}
/** every station's pads (player ids per pad) and seconds until it starts (0: not starting) */
function padsMsg(room) {
  const q = queueOf(room), now = Date.now(), out = {};
  for (const k in q) out[k] = { p: q[k].pads, s: q[k].startAt ? Math.max(0.01, (q[k].startAt - now) / 1000) : 0 };
  return { t: 'pads', q: out };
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
    const full = q[k].pads.every((pad, i) => pad.length >= STATIONS[k][i]);
    if (full && !q[k].startAt) q[k].startAt = Date.now() + START_MS;
    else if (!full) q[k].startAt = 0;
  }
  toRoom(room, padsMsg(room));
}

// ------------------------------------------------------------------ matches
/* The phases and their lengths are game/match.js's. Each game works out its own player's hits
   and sends them ('hit'); this keeps everyone's health, the clock, the rounds and the score, and
   passes on what the others need to see (shots, swings, grenades: 'fx'). */
// (pick: the games' 2 s map reveal after the vote (match.js VOTE_REVEAL_MS) + their 15 s weapon pick)
const PHASE_MS = { vote: 10000, pick: 17200, countdown: 3000, fight: 100000, roundEnd: 4000, lastRound: 3200, results: 14000 };
const ROUNDS_TO_WIN = 5, MAX_HP = 150;
const LATE_HIT_MS = 3000;            // a hit from someone already dead still counts this long (their grenade, a trade)
let nextMatch = 1;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const members = mt => [...mt.players.values()].filter(m => !m.gone);
function toMatch(mt, msg, except) {
  const s = JSON.stringify(msg);
  for (const m of members(mt)) if (m.p !== except) m.p.conn.send(s);
}
/** a full station: its players go to a match (first a map vote) */
function launch(room, k) {
  const q = room.queue[k], ffa = k === 'ffa', roster = [];
  q.pads.forEach((pad, ti) => pad.forEach(id => {
    const p = room.players.get(id);
    if (p && !p.match) roster.push({ p, team: ffa ? 'ffa' + roster.length : ti ? 'red' : 'blue' });
  }));
  q.pads = STATIONS[k].map(() => []); q.startAt = 0;
  toRoom(room, padsMsg(room));
  if (roster.length < 2) return;
  startMatch(room, k, roster);
}
/** a match for these players ([{ p, team }], all in this room). Its ID (shown on the Tab board)
    is a short code, so a match can be told apart in a report */
function startMatch(room, k, roster) {
  const ffa = k === 'ffa', code = crypto.randomBytes(3).toString('hex').toUpperCase();
  for (const r of roster) unqueue(r.p, true);
  const mt = { id: nextMatch++, code, room, st: k, ffa, players: new Map(), scores: {}, round: 1, phase: 'vote', endsAt: Date.now() + PHASE_MS.vote, votes: new Map(), winner: null };
  for (const r of roster) {
    r.p.match = mt;
    mt.players.set(r.p.id, { p: r.p, team: r.team, hp: MAX_HP, alive: true, diedAt: 0, ready: false, gone: false });
    mt.scores[r.team] = 0;
  }
  (room.matches || (room.matches = new Set())).add(mt);
  toMatch(mt, { t: 'mstart', id: mt.id, code, st: k,
    roster: roster.map(r => ({ id: r.p.id, name: r.p.name, team: r.team, colors: r.p.colors })) });
  log(`match ${mt.id} [${code}] (${k}) in server ${room.id}: ${roster.map(r => r.p.name).join(', ')}`);
}

// ------------------------------------------------------------------ PLAY: the online queue
/* The lobby's PLAY button (their ask, 2026-12-08: not a walk to the pads): you're queued for a mode
   with everyone searching on this whole game server, whichever of its servers (rooms) they're in.
   Once there are enough for a match it starts; players from other rooms are moved to one room
   first (as Roblox moves you to a match's server): the one most of them are in that has space for
   the rest, else a new one. The pads stay for playing with the people in your own room. */
const MM = {};
for (const k in STATIONS) MM[k] = [];                         // mode -> who is searching, longest first
const mmNeed = k => STATIONS[k].reduce((a, b) => a + b, 0);
/** everyone searching for k: how many are */
function mmTell(k) {
  const s = JSON.stringify({ t: 'mm', st: k, n: MM[k].length, need: mmNeed(k) });
  for (const o of MM[k]) o.conn.send(s);
}
/** off the queue (quiet: their game needn't be told, a match is starting) */
function unqueue(p, quiet) {
  const k = p.mm;
  if (!k) return false;
  p.mm = null;
  const i = MM[k].indexOf(p);
  if (i >= 0) MM[k].splice(i, 1);
  if (!quiet) p.conn.send({ t: 'mm', st: null });
  mmTell(k);
  return true;
}
function mmJoin(p, k) {
  if (p.mm) unqueue(p, true);
  if (!isStation(k) || !p.room || p.match || p.w !== 0) { p.conn.send({ t: 'mm', st: null }); return; }
  if (unpad(p)) checkPads(p.room);
  p.mm = k;
  MM[k].push(p);
  mmTell(k);
  const need = mmNeed(k);
  while (MM[k].length >= need) {
    const group = MM[k].splice(0, need);
    for (const o of group) o.mm = null;
    const n = new Map();
    for (const o of group) n.set(o.room, (n.get(o.room) || 0) + 1);
    let room = null;
    for (const [r, c] of [...n].sort((a, b) => b[1] - a[1])) if (r.players.size + need - c <= MAX_PLAYERS) { room = r; break; }
    if (!room) { room = { id: nextRoom++, players: new Map() }; rooms.set(room.id, room); }
    for (const o of group) if (o.room !== room) { leave(o); enter(o, room); }
    const order = shuffle(group.slice());
    startMatch(room, k, order.map((o, i) => ({ p: o, team: k === 'ffa' ? 'ffa' + i : i < STATIONS[k][0] ? 'blue' : 'red' })));
  }
  mmTell(k);
}
function setPhase(mt, phase, ms, extra) {
  mt.phase = phase; mt.endsAt = Date.now() + ms;
  toMatch(mt, Object.assign({ t: 'mphase', p: phase, ms, r: mt.round, sc: mt.scores, mw: mt.winner }, extra));
}
/** everyone back up; where each one starts: their place in their team (FFA: shuffled every round) */
function startRound(mt) {
  const list = members(mt), sp = {}, per = {};
  (mt.ffa ? shuffle(list.slice()) : list).forEach((m, i) => { sp[m.p.id] = mt.ffa ? i : (per[m.team] = (per[m.team] || 0) + 1) - 1; });
  for (const m of list) { m.hp = MAX_HP; m.alive = true; m.diedAt = 0; }
  setPhase(mt, 'countdown', PHASE_MS.countdown, { sp, off: mt.ffa ? Math.floor(Math.random() * 64) : 0 });
}
/** one team left standing (or the clock ran out: more alive, then more health, wins) */
function roundOver(mt, timeout) {
  if (mt.phase !== 'fight') return;
  const alive = [...new Set(members(mt).filter(m => m.alive).map(m => m.team))];
  let win = null;
  if (alive.length <= 1) win = alive[0] || null;
  else if (timeout) {
    const score = t => members(mt).filter(m => m.team === t && m.alive).reduce((s, m) => s + 1000 + m.hp, 0);
    alive.sort((x, y) => score(y) - score(x));
    win = score(alive[0]) > score(alive[1]) ? alive[0] : null;
  } else return;
  if (win) mt.scores[win]++;
  const over = !!win && mt.scores[win] >= ROUNDS_TO_WIN;
  if (over) mt.winner = win;
  setPhase(mt, 'roundEnd', over ? PHASE_MS.lastRound : PHASE_MS.roundEnd, { win });
}
function endMatch(mt, why) {
  toMatch(mt, { t: 'mend', why: why || '' });
  for (const m of mt.players.values()) if (m.p.match === mt) m.p.match = null;
  if (mt.room.matches) mt.room.matches.delete(mt);
  log(`match ${mt.id} over${why ? ' (' + why + ')' : ''}`);
}
function stepMatch(mt, now) {
  if (now < mt.endsAt) return;
  switch (mt.phase) {
    case 'vote': {
      // the most votes wins (a tie: one of them); nobody voted: Random. The games turn the winner
      // into a map (0 = Random: the one `rs` picks), so this needn't know the maps
      const n = new Map();
      for (const i of mt.votes.values()) n.set(i, (n.get(i) || 0) + 1);
      const top = Math.max(0, ...n.values()), best = top ? [...n.keys()].filter(i => n.get(i) === top) : [0];
      toMatch(mt, { t: 'mvote', v: [...mt.votes], win: best[Math.floor(Math.random() * best.length)], rs: Math.floor(Math.random() * 1e9) });
      mt.phase = 'pick'; mt.endsAt = now + PHASE_MS.pick;
      break;
    }
    case 'pick': startRound(mt); break;
    case 'countdown': setPhase(mt, 'fight', PHASE_MS.fight); break;
    case 'fight': roundOver(mt, true); break;
    case 'roundEnd': if (mt.winner) setPhase(mt, 'results', PHASE_MS.results); else { mt.round++; startRound(mt); } break;
    case 'results': endMatch(mt); break;
  }
}
function killed(mt, v, k, w, h, g) {
  v.alive = false; v.hp = 0; v.diedAt = Date.now();
  toMatch(mt, { t: 'mkill', v: v.p.id, k: k ? k.p.id : 0, w, h, g });
  roundOver(mt, false);
}
/** out of the match (left it, went back to the lobby, or left the server) */
function leaveMatch(p) {
  const mt = p.match;
  if (!mt) return;
  p.match = null;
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
    else { mt.winner = left[0].team; setPhase(mt, 'results', PHASE_MS.results, { ff: 1 }); }
    return;
  }
  if (wasAlive) roundOver(mt, false);
}
const fxNum = v => (typeof v === 'number' && Math.abs(v) < 1e5 ? Math.round(v * 100) / 100 : 0);
const fxVec = v => (Array.isArray(v) && v.length === 3 ? v.map(fxNum) : [0, 0, 0]);
const weaponId = w => (typeof w === 'string' && /^\w{1,16}$/.test(w) ? w : '');
/** only the fields the games use, in their shapes */
function cleanFx(m) {
  if (!['shot', 'melee', 'nade', 'rl'].includes(m.k)) return null;
  return { k: m.k, w: weaponId(m.w), h: m.h ? 1 : 0, o: fxVec(m.o), v: fxVec(m.v), f: Math.min(10, Math.max(0, fxNum(m.f))),
    e: Array.isArray(m.e) ? m.e.slice(0, 4).map(fxVec) : [] };
}

function onMessage(p, text) {
  // at most 120 messages a second (the game sends ~16, plus a few per shot in a match);
  // anything past that is dropped
  const now = Date.now();
  if (now - p.rateT > 1000) { p.rateT = now; p.rateN = 0; }
  if (++p.rateN > 120) return;
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'hello':
      if (p.room) return;
      p.want = cleanName(m.name); p.colors = cleanColors(m.colors); p.wins = count(m.wins); p.kills = count(m.kills);
      cleanBadges(p, m);
      enter(p, pickRoom(+m.room));
      break;
    case 'me':       // new name, look or totals
      if (!p.room) return;
      p.want = cleanName(m.name); p.name = uniqueName(p.room, p.want, p);
      p.colors = cleanColors(m.colors); p.wins = count(m.wins); p.kills = count(m.kills);
      cleanBadges(p, m);
      toRoom(p.room, Object.assign({ t: 'me' }, info(p)));
      break;
    case 's':        // where you are: [x, y, z, vx, vy, vz, yaw, pitch, flags, slot], w = 0 lobby / 1 range / 2 match
      if (!p.room || !Array.isArray(m.d) || (m.d.length !== 9 && m.d.length !== 10) || !m.d.every(v => typeof v === 'number' && Math.abs(v) < 1e5)) return;
      p.d = m.d; p.w = m.w === 1 || m.w === 2 ? m.w : 0;
      if (p.w !== 0 && unpad(p)) checkPads(p.room);      // left the lobby: off the pads
      if (p.w !== 0 && p.mm && !p.match) unqueue(p);      // (and off the PLAY queue)
      break;
    case 'pad': {    // stepped on a pad ({st, i}: station, pad) or off them all ({st: null})
      if (!p.room || p.match) return;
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
    case 'vote': {   // map vote: 0 = Random, 1.. = the maps in game/maps.js's order (MAPS.arenas)
      const mt = p.match, i = m.i | 0;
      if (!mt || mt.phase !== 'vote' || i < 0 || i > 31) return;
      mt.votes.set(p.id, i);
      toMatch(mt, { t: 'mvote', v: [...mt.votes] });      // who voted for what: [[id, choice], ...]
      break;
    }
    case 'ready':    // weapons picked (the round can start once everyone has)
    case 'load': {   // weapons changed
      const mt = p.match, me = mt && mt.players.get(p.id);
      if (!me || me.gone || !Array.isArray(m.l) || m.l.length !== 4 || !m.l.every(x => weaponId(x))) return;
      toMatch(mt, { t: 'mload', id: p.id, l: m.l }, p);
      if (m.t === 'ready' && mt.phase === 'pick') {
        me.ready = true;
        if (members(mt).every(x => x.ready)) startRound(mt);
      }
      break;
    }
    case 'hit': {    // your hit on someone: {v: their id, n: damage, h: head, w: weapon, g: 'backstab'}
      const mt = p.match;
      if (!mt || mt.phase !== 'fight') return;
      const me = mt.players.get(p.id), v = mt.players.get(+m.v);
      if (!me || !v || me === v || me.gone || !v.alive || v.gone || (!mt.ffa && me.team === v.team)) return;
      if (!me.alive && now - me.diedAt > LATE_HIT_MS) return;
      const n = Math.min(300, Math.max(0, +m.n || 0));
      if (!(n > 0)) return;
      const w = weaponId(m.w), h = m.h ? 1 : 0, g = m.g === 'backstab' ? 'backstab' : null;
      v.hp = Math.max(0, Math.round((v.hp - n) * 100) / 100);
      toMatch(mt, { t: 'mdmg', v: v.p.id, a: p.id, n, hp: v.hp, h, w, g });
      if (v.hp <= 0) killed(mt, v, me, w, h, g);
      break;
    }
    case 'fx': {     // what the others should see you do
      const mt = p.match, me = mt && mt.players.get(p.id), fx = me && !me.gone && cleanFx(m);
      if (fx) toMatch(mt, Object.assign(fx, { t: 'fx', id: p.id }), p);
      break;
    }
    case 'mleave': leaveMatch(p); break;
    case 'mm':       // PLAY: search for a mode ({st}), or stop ({st: null})
      if (!p.room) return;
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
      toRoom(p.room, { t: 'chat', id: p.id, name: p.name, text: t });
      break;
    }
    case 'list':
      p.conn.send({ t: 'list', max: MAX_PLAYERS, rooms: [...rooms.values()].map(r => ({ id: r.id, n: r.players.size })) });
      break;
    case 'join': {  // move to another server from the list
      const r = rooms.get(+m.room);
      if (!p.room || !r || r === p.room) return;
      if (r.players.size >= MAX_PLAYERS) { p.conn.send({ t: 'sys', text: `Server ${r.id} is full.` }); return; }
      leave(p); enter(p, r);
      break;
    }
  }
}

// everyone's latest state, to everyone in the same room
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.size < 2) continue;
    const list = [];
    for (const o of room.players.values()) if (o.d) list.push([o.id, o.w, ...o.d]);
    if (list.length) toRoom(room, { t: 'snap', p: list });
  }
}, TICK_MS);
// pads that have counted down, match clocks
setInterval(() => {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    try {
      if (room.queue) for (const k in room.queue) if (room.queue[k].startAt && now >= room.queue[k].startAt) launch(room, k);
      if (room.matches) for (const mt of [...room.matches]) stepMatch(mt, now);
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
   account is its name, a salted PBKDF2 hash of its password, its save (the game's Settings.data:
   look, loadout, cubes, what it owns...) and what it bought with real money.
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
const Store = (() => {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && tok) {
    const cmd = async args => {
      const r = await httpsJson(url, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
      if (!r.json || r.json.error) throw new Error('database: ' + ((r.json && r.json.error) || 'HTTP ' + r.status));
      return r.json.result;
    };
    return { kind: 'Upstash Redis', on: true,
      get: async k => { const v = await cmd(['GET', k]); return v ? JSON.parse(v) : null; },
      set: (k, v, sec) => cmd(sec ? ['SET', k, JSON.stringify(v), 'EX', String(sec)] : ['SET', k, JSON.stringify(v)]),
      del: k => cmd(['DEL', k]), flush() {} };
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
  return { kind: 'file ' + (process.env.ACCOUNTS_FILE ? file : 'data/accounts.json'), on: !process.env.RENDER,
    get: async k => { const e = db[k]; if (!e) return null; if (e.x && e.x < Date.now()) { delete db[k]; later(); return null; } return JSON.parse(JSON.stringify(e.v)); },
    set: async (k, v, sec) => { db[k] = { v: JSON.parse(JSON.stringify(v)), x: sec ? Date.now() + sec * 1000 : 0 }; later(); },
    del: async k => { delete db[k]; later(); }, flush };
})();
// (one server: what was read or written is kept here too, so a save is one database write)
const accCache = new Map(), sessCache = new Map();
function remember(map, k, v) { map.delete(k); map.set(k, v); if (map.size > 2000) map.delete(map.keys().next().value); }
async function getAccount(key) {
  if (accCache.has(key)) return accCache.get(key);
  const a = await Store.get('acct:' + key);
  if (a) remember(accCache, key, a);
  return a;
}
async function putAccount(a) { remember(accCache, a.key, a); await Store.set('acct:' + a.key, a); }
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
const paidOf = a => ({ cubes: (a.paid && a.paid.cubes) || 0, prem: !!(a.paid && a.paid.prem) });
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
// (behind Render's proxy the caller is the last address it added)
const clientIp = req => String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '?';

// ------------------------------------------------------------------ real money (Stripe)
/* The shop's cube packs and the Premium Pass are bought with real dollars through Stripe Checkout
   (Stripe's own payment page). Off until this server has STRIPE_SECRET_KEY and
   STRIPE_WEBHOOK_SECRET (and keeps accounts): see the reply that came with this. A payment is
   added to the account when Stripe calls /stripe/webhook (signed with the webhook secret, so
   nobody else can), never on the game's word. The games pick it up by themselves (account.js).
   Keep in step with game/menus.js STORE_DEFAULT. */
const PRODUCTS = [
  { id: 'cubes40', name: '40 Cubes', cubes: 40, usd: 0.99 },
  { id: 'cubes220', name: '220 Cubes', cubes: 220, usd: 4.99, tag: '+10%' },
  { id: 'cubes480', name: '480 Cubes', cubes: 480, usd: 9.99, tag: '+20%' },
  { id: 'cubes1000', name: '1,000 Cubes', cubes: 1000, usd: 19.99, tag: 'Best value' },
  { id: 'pass', name: 'Premium Pass (Season 1)', pass: true, usd: 4.99 }
];
const payOn = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && Store.on);
const storeInfo = () => ({ on: payOn(), items: PRODUCTS.map(p => ({ id: p.id, cubes: p.cubes || 0, pass: !!p.pass, usd: p.usd, tag: p.tag || '' })) });
const publicUrl = req => String(process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL
  || ((String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https' ? 'https' : 'http') + '://' + req.headers.host)).replace(/\/+$/, '');
function stripeApi(pathname, form) {
  return httpsJson('https://api.stripe.com/v1/' + pathname, { body: new URLSearchParams(form).toString(),
    headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' } });
}
/** a paid checkout: the cubes / the Pass go on its account (once, however often Stripe says it) */
async function credit(s) {
  const md = s.metadata || {}, it = PRODUCTS.find(x => x.id === md.item), a = md.account ? await getAccount(String(md.account)) : null;
  if (!a || !it) { log(`payment ${s.id}: no account or item (${md.account}, ${md.item})`); return; }
  a.paid = a.paid || { cubes: 0, prem: false, ids: [] };
  if (!Array.isArray(a.paid.ids)) a.paid.ids = [];
  if (a.paid.ids.includes(s.id)) return;
  a.paid.ids.push(s.id);
  if (a.paid.ids.length > 300) a.paid.ids.shift();
  if (it.cubes) a.paid.cubes = (a.paid.cubes || 0) + it.cubes;
  if (it.pass) a.paid.prem = true;
  await putAccount(a);
  log(`payment: ${a.name} bought ${it.id} (${(s.amount_total || 0) / 100} ${s.currency || ''})`);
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
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ok');
}
/** where Stripe's page sends you back: a thank-you (the game, still open in its own tab, gets it by itself) */
function paidPage(req, res) {
  const ok = new URL(req.url, 'http://x').searchParams.get('ok') === '1';
  const body = Buffer.from(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Web Rivals</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#12151d;color:#fff;font:600 17px system-ui,sans-serif;text-align:center">
<div style="padding:24px"><div style="font-size:30px;font-weight:800;margin-bottom:10px">${ok ? 'Thank you!' : 'Payment cancelled'}</div>
<div>${ok ? 'Your purchase is on its way to your account. Go back to the game: it arrives there by itself in a few seconds.' : 'Nothing was charged.'}</div>
<p style="margin-top:22px"><a style="color:#4fe6ff" href="/">Open the game</a></p></div></body>`);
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
  if (name === 'hello' || name === 'store') return sendJson(res, 200, { ok: true, accounts: Store.on, store: storeInfo() });
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only.' });
  const raw = await readBody(req, MAX_SAVE + 4096);
  if (!raw) return sendJson(res, 413, { ok: false, error: 'Too big.' });
  let m = null;
  try { m = JSON.parse(raw.toString('utf8')); } catch (e) { /* bad body */ }
  if (!m || typeof m !== 'object') return sendJson(res, 400, { ok: false, error: 'Bad request.' });
  if (!Store.on) return sendJson(res, 503, { ok: false, error: 'This server doesn\'t keep accounts.' });
  switch (name) {
    case 'signup': {
      const nm = String(m.name || '').trim(), pass = String(m.pass || ''), e = badName(nm) || badPass(pass, nm);
      if (e) return sendJson(res, 400, { ok: false, error: e });
      if (limited(ip, 'signup', 8, 3600000)) return sendJson(res, 429, { ok: false, error: 'Too many new accounts from here: try again later.' });
      const key = nm.toLowerCase();
      if (await getAccount(key)) return sendJson(res, 409, { ok: false, error: 'That username is already taken.' });
      const salt = crypto.randomBytes(16).toString('hex'), hash = await hashPass(pass, salt);
      if (await getAccount(key)) return sendJson(res, 409, { ok: false, error: 'That username is already taken.' });     // (two at once)
      const a = { key, name: nm, salt, hash, created: Date.now(), data: null, savedAt: 0, paid: { cubes: 0, prem: false, ids: [] } };
      await putAccount(a);
      log(`new account: ${nm}`);
      return sendJson(res, 200, { ok: true, name: nm, token: await newSession(a), data: null, paid: paidOf(a) });
    }
    case 'login': {
      if (limited(ip, 'login', 15, 300000)) return sendJson(res, 429, { ok: false, error: 'Too many tries: wait a few minutes.' });
      const nm = String(m.name || '').trim(), a = nm && nm.length <= 20 ? await getAccount(nm.toLowerCase()) : null;
      // (nouser: the game may still have it from before accounts were kept here, and moves it up)
      if (!a) return sendJson(res, 401, { ok: false, code: 'nouser', error: 'Incorrect username or password.' });
      const h = Buffer.from(await hashPass(String(m.pass || '').slice(0, 200), a.salt), 'hex'), want = Buffer.from(a.hash, 'hex');
      if (h.length !== want.length || !crypto.timingSafeEqual(h, want)) return sendJson(res, 401, { ok: false, error: 'Incorrect username or password.' });
      return sendJson(res, 200, { ok: true, name: a.name, token: await newSession(a), data: a.data, paid: paidOf(a) });
    }
    case 'session': {      // still logged in? (the game opening)
      const a = await sessionAccount(m.token);
      if (!a) return sendJson(res, 401, { ok: false, error: 'Logged out.' });
      return sendJson(res, 200, { ok: true, name: a.name, data: a.data, paid: paidOf(a) });
    }
    case 'save': {
      const a = await sessionAccount(m.token), d = m.data;
      if (!a) return sendJson(res, 401, { ok: false, error: 'Logged out.' });
      if (!d || typeof d !== 'object' || Array.isArray(d)) return sendJson(res, 400, { ok: false, error: 'Bad save.' });
      a.data = d; a.data.name = a.name; a.savedAt = +d.savedAt || Date.now();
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
      const a = await sessionAccount(m.token), it = PRODUCTS.find(x => x.id === m.item);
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
  } catch (e) {
    log(`${p}: ${e.message}`);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Server error: try again.' });
    else res.end();
    return;
  }
  serveFile(req, res);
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
    lv: 1, sk: 0, paint: null, wraps: {}, ping: 0 };
  // one bad message must never take the server (and everyone's game) down
  conn.onmessage = text => { try { onMessage(p, text); } catch (e) { log(`message from ${p.name} failed: ${e.message}`); } };
  conn.onclose = () => { conns.delete(conn); leave(p); };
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
  console.log(`Web Rivals server is running. Play: http://localhost:${PORT}`);
  console.log(Store.on ? `Accounts are kept in ${Store.kind}.` : 'Accounts: no database set (UPSTASH_REDIS_REST_URL), so the games keep them in each browser.');
  if (payOn()) console.log('Real-money purchases are on (Stripe).');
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
