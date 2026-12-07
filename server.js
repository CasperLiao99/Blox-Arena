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
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), zlib = require('zlib');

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
const info = p => ({ id: p.id, name: p.name, colors: p.colors, wins: p.wins, kills: p.kills, w: p.w });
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
// (pick: the games' 1.5 s map reveal after the vote + their 15 s weapon pick)
const PHASE_MS = { vote: 10000, pick: 16700, countdown: 3000, fight: 100000, roundEnd: 4000, lastRound: 3200, results: 14000 };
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
  const mt = { id: nextMatch++, room, st: k, ffa, players: new Map(), scores: {}, round: 1, phase: 'vote', endsAt: Date.now() + PHASE_MS.vote, votes: new Map(), winner: null };
  for (const r of roster) {
    r.p.match = mt;
    mt.players.set(r.p.id, { p: r.p, team: r.team, hp: MAX_HP, alive: true, diedAt: 0, ready: false, gone: false });
    mt.scores[r.team] = 0;
  }
  (room.matches || (room.matches = new Set())).add(mt);
  toMatch(mt, { t: 'mstart', id: mt.id, st: k,
    roster: roster.map(r => ({ id: r.p.id, name: r.p.name, team: r.team, colors: r.p.colors })) });
  log(`match ${mt.id} (${k}) in server ${room.id}: ${roster.map(r => r.p.name).join(', ')}`);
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
      enter(p, pickRoom(+m.room));
      break;
    case 'me':       // new name, look or totals
      if (!p.room) return;
      p.want = cleanName(m.name); p.name = uniqueName(p.room, p.want, p);
      p.colors = cleanColors(m.colors); p.wins = count(m.wins); p.kills = count(m.kills);
      toRoom(p.room, Object.assign({ t: 'me' }, info(p)));
      break;
    case 's':        // where you are: [x, y, z, vx, vy, vz, yaw, pitch, flags, slot], w = 0 lobby / 1 range / 2 match
      if (!p.room || !Array.isArray(m.d) || (m.d.length !== 9 && m.d.length !== 10) || !m.d.every(v => typeof v === 'number' && Math.abs(v) < 1e5)) return;
      p.d = m.d; p.w = m.w === 1 || m.w === 2 ? m.w : 0;
      if (p.w !== 0 && unpad(p)) checkPads(p.room);      // left the lobby: off the pads
      break;
    case 'pad': {    // stepped on a pad ({st, i}: station, pad) or off them all ({st: null})
      if (!p.room || p.match) return;
      const q = queueOf(p.room), i = m.i | 0;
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
// keep links alive through proxies / tunnels, and drop the ones that went silent
setInterval(() => {
  const now = Date.now();
  for (const c of conns) { if (now - c.seen > 60000) c.close(1001); else c.frame(9, Buffer.alloc(0)); }
}, 20000);

// ------------------------------------------------------------------ http + upgrade
const conns = new Set();
const server = http.createServer(serveFile);
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (new URL(req.url, 'http://x').pathname !== '/ws' || !key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
  if (conns.size >= MAX_CONNS || stopping) { socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const conn = new Conn(socket);
  conns.add(conn);
  const p = { id: nextId++, conn, room: null, match: null, want: 'Guest', name: 'Guest', colors: cleanColors(), wins: 0, kills: 0, w: 0, d: null, rateT: 0, rateN: 0, chatT: 0 };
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
  server.close();
  setTimeout(() => process.exit(0), 800);
});

server.listen(PORT, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log(`Web Rivals server is running. Play: http://localhost:${PORT}`);
  if (lan.length) console.log(`Friends on the same Wi-Fi: ${lan.map(a => `http://${a}:${PORT}`).join('  or  ')}`);
  console.log('Close this window (or press Ctrl+C) to stop it.');
  if (process.argv.includes('--open')) {
    const url = `http://localhost:${PORT}`;
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    require('child_process').exec(cmd);
  }
});
server.on('error', e => {
  console.log(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use: is the server already running in another window?` : 'Server error: ' + e.message);
  process.exitCode = 1;
});
