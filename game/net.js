/* =====================================================================
   net.js — online play. Opened from the game server (Play Online.bat,
   or node server.js and then http://<host>:8080) you join one of its
   servers (up to 12 players, filled like Roblox's), see everyone who is
   in the lobby, share one chat, and can switch servers from the server
   list. Opened as a file the game stays singleplayer.
   Online the queue pads are the server's, and the matches they start
   are real players only (no bots): your game works out your own shots
   and sends the hits; the server keeps everyone's health, the clock,
   the rounds and the score. The range is still your own.
   ===================================================================== */
'use strict';

const NET_SEND = 1 / 20;     // your state goes out 20 times a second (it was 15: watching someone stepped); server.js sends news 30 a second
const NET_DELAY = 0.12;      // others are drawn this far behind their quickest update (by their clock: snap), between two of them...
const NET_DELAY_MIN = 0.08, NET_DELAY_MAX = 0.35;   // ...then as far as their updates have needed lately (snap: p.want), within these
const isWeaponId = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(WEAPON_DEFS, id);
// what you play on, for the player list's icon (server.js DEVICES): a phone, a tablet or a computer
const NET_DEV = (() => {
  const u = navigator.userAgent || '';
  if (/iPad|Tablet/i.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) || (/Android/i.test(u) && !/Mobile/i.test(u))) return 'pad';
  return /Mobi|iPhone|iPod|Android/i.test(u) ? 'phone' : 'pc';
})();

// leaving the page (tab closed, reload, navigating away): say goodbye at once, so the others
// see you go straight away
addEventListener('pagehide', () => { if (Net.ws) Net.ws.close(); });
// back from being hidden (minimized, another tab, a phone's other app): the game drew no frames
// meanwhile, and what the server said may have waited, so the match's clock is asked again
document.addEventListener('visibilitychange', () => { if (!document.hidden && (Net.match || Spec.on)) Net.send({ t: 'mclock' }); });
// kicked (Net.kick): only its two buttons take keys; nothing reaches the game behind it
addEventListener('keydown', e => {
  if (!Net.kicked) return;
  e.stopPropagation();
  if (e.code !== 'Tab' && !(e.target && e.target.closest && e.target.closest('#kick'))) e.preventDefault();
}, true);

const Net = {
  enabled: /^https?:$/.test(location.protocol),
  ws: null, wanted: false, online: false, id: 0, room: 0, max: 12, ping: 0,
  players: new Map(),        // id -> { id, name, colors, wins, kills, w, buf: [{t, d}], agent, load }
  rooms: null, sendT: 0, tries: 0, retryT: 0,
  pads: null,                // the lobby's pads as the server has them: { '1v1': { p: [[ids], [ids]], s: seconds to start }, ... }
  match: null,               // your online match: { id, st, roster: [{id, name, team, colors}], ids: the others' ids, team, sp, off }
  watch: null,               // the match you're watching from the lobby (spectate.js): { id, roster, ids }
  hits: new Map(),           // your hits this frame, one message per victim (a shotgun's pellets add up)
  ps: null,                  // the private server you're in: { owner, name, mine } (null: a public one)
  psWant: null, psAsk: null, // what brings you back into it if the link drops ({ code } or { own }); what you last asked for
  kicked: null,              // out of the game: { code, title, text, kind } (onKick: your account joined from another game, or an admin's kick or ban)

  /** after log in / guest: connect (and keep trying if the link drops) */
  start() { if (this.enabled) { this.wanted = true; this.connect(); } },
  connect() {
    if (!this.enabled || this.ws || this.kicked) return;
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch (e) { return; }
    this.ws = ws;
    this.info('Connecting…');
    // (who you are: your login, so your friends see you; and where to go first: see where())
    // (the Map Studio's page says hello as a studio: no server to join, no game taken over. server.js studioHello)
    ws.onopen = () => this.send(StudioPage.on
      ? { t: 'hello', studio: 1, tok: Account.token || null, gid: GAME_ID, did: DEVICE_ID || undefined, colors: Avatar.of(Settings.data) }
      : Object.assign({ t: 'hello', room: this.room || +new URLSearchParams(location.search).get('server') || 0, tok: Account.token || null, gid: GAME_ID, did: DEVICE_ID || undefined }, this.where(), this.me()));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m && typeof m.t === 'string') this.onMessage(m); };
    ws.onclose = e => this.onClose(e);
  },
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); },
  /** where this game asks to go first: a private server (its link, ?ps=, or the one you were in
      before the link dropped or the page reloaded into an update), or a friend (?join=name: their
      profile's Join on the website), or a party (?pjoin=name: JOIN on their invite, on the website: server.js
      partyWebAccept). The link is used once (a reload goes to a public server) */
  where() {
    const out = {};
    let ps = this.psWant;
    if (!this.urlUsed) {
      this.urlUsed = true;
      try { const k = JSON.parse(sessionStorage.getItem('wr-ps') || 'null'); sessionStorage.removeItem('wr-ps'); if (!ps && k && typeof k === 'object') ps = k; } catch (e) { /* ignore */ }
      const q = new URLSearchParams(location.search), code = q.get('ps'), fj = q.get('join'), pj = q.get('pjoin');
      if (code && /^[0-9a-f]{32}$/i.test(code)) ps = { code: code.toLowerCase() };
      else if (pj && /^\w{1,20}$/.test(pj)) { out.pj = pj; ps = null; }
      else if (fj && /^\w{1,20}$/.test(fj)) { out.fj = fj; ps = null; }
      if (code || fj || pj) {
        q.delete('ps'); q.delete('join'); q.delete('pjoin');
        try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) { /* ignore */ }
      }
    }
    if (ps) { out.ps = ps; this.psAsk = ps; }
    return out;
  },
  me() {
    const s = Settings.data;
    // (and what the others show of you: level, win streak, name colour, your wraps)
    return { name: Account.user ? Account.shownName() : G.player.name, colors: Avatar.of(s), dev: NET_DEV,
      wins: s.stats.wins | 0, kills: s.stats.kills | 0, lv: Progress.level().lv, sk: s.streak | 0, paint: s.paint || null, wraps: Progress.wearAll(),
      charms: Progress.charmAll(), fins: Progress.finAll(), dq: { nobody: 0, friends: 1 }[s.duelReq] ?? 2,     // (dq: who may challenge you, Settings)
      // (the small profile's: matches played, and the Primary, Secondary, Melee and Utility held the longest: profile.js)
      mt: s.stats.matches | 0, mp: mostPlayed(s.wstats, s.loadout) };
  },
  /** your name, look or totals changed */
  sendMe() { if (this.online) this.send(Object.assign({ t: 'me' }, this.me())); },
  /** logged in (or out) since connecting: the server ties this game to the account (friends see you) */
  auth() { if (this.online) this.send({ t: 'auth', tok: Account.token || null }); },
  /** join a friend where they are (the Servers list) */
  joinFriend(name) { if (this.canMove()) this.send({ t: 'fjoin', u: String(name) }); },
  /** a private server: { own: its owner's username } or { code: its link's } */
  joinPs(q) { if (this.canMove()) { this.psAsk = q; this.send(Object.assign({ t: 'psjoin' }, q)); } },
  /** out of the private server, into a public one */
  leavePs() { if (this.canMove() && this.ps) { this.psWant = null; this.send({ t: 'pub' }); } },
  canMove() {
    if (!this.online) return false;
    if (G.state !== 'lobby') { Chat.system('Go back to the lobby first.'); return false; }
    return true;
  },
  chat(text) { this.send({ t: 'chat', text }); },
  list() { this.send({ t: 'list' }); },
  joinRoom(id) { if (this.online && id !== this.room && G.state === 'lobby') this.send({ t: 'join', room: id }); },
  info(text) { const el = $('tr-server'); if (el && el.textContent !== text) el.textContent = text; },
  showCount() { this.info(`${this.ps ? 'Private server' : FFA.on ? 'FFA server ' + this.room : 'Server ' + this.room} · ${this.players.size + 1}/${this.max}`); },

  onMessage(m) {
    switch (m.t) {
      case 'welcome': {
        // the server runs another build than this page (it was updated, see Publish.bat): load it
        if (m.v && window.GAME_VERSION && m.v !== window.GAME_VERSION && this.reloadForUpdate()) break;
        const moved = this.online;
        this.clear();
        this.online = true; this.tries = 0;
        setTimeout(() => AdminTools.resend(), 0);             // (an admin's Invincibility, OHKO: admin.js)
        ModeMaps.onNet(m.mm);                                  // (which maps each mode votes on: modemaps.js)
        MapStore.onList(m.cm);                                 // (the maps made in the Map Studio: mapstore.js)
        this.id = m.id; this.room = m.room; this.max = m.max || 12;
        // a private server: its owner's, its name. What brings you back if the link drops: the link
        // you came by, else its owner's name (members and friends get in by it)
        const ps = m.ps && typeof m.ps === 'object' ? m.ps : null, ask = this.psAsk;
        this.ps = ps ? { owner: String(ps.owner || ''), name: String(ps.name || 'Private server').slice(0, 50), mine: !!ps.mine } : null;
        this.psWant = !this.ps ? null : ask && (ask.code || String(ask.own || '').toLowerCase() === this.ps.owner.toLowerCase()) ? ask : { own: this.ps.owner };
        this.psAsk = null;
        for (const d of m.players || []) if (d.id !== this.id) this.add(d);
        if (m.name) G.player.name = m.name;             // the server keeps names unique in a server
        // online, the lobby is real people only; the pad you stand on is said again to this server
        if (G.state === 'lobby') { Lobby.dropNpcs(); Lobby.myPad = null; }
        const where = !this.ps ? (m.ffa ? 'a Free For All server' : 'server ' + m.room) : this.ps.mine ? 'your private server' : this.ps.owner + '\'s private server';
        Chat.system(`${moved ? 'Moved to' : 'Joined'} ${where} · ${this.players.size + 1}/${this.max} players`);
        FFA.onWelcome(m.ffa);                         // (an FFA server or not: ffa.js)
        if (this.ps) Chat.system('Private server: every weapon is yours to use here, and nothing counts toward your stats, level, tasks or contracts.');
        this.showCount();
        RbxGame.rehome();                             // (the lobby's scripts: this server's now: rbx_game.js)
        break;
      }
      // (the Map Studio's page: let in, or not: studiopage.js)
      case 'studio_ok':
        if (m.v && window.GAME_VERSION && m.v !== window.GAME_VERSION && this.reloadForUpdate()) break;
        this.online = true; this.tries = 0; this.id = m.id;
        MapStore.onList(m.cm); ModeMaps.onNet(m.mm);
        StudioPage.onOk(m);
        break;
      case 'studio_no': StudioPage.onNo(m); break;
      case 'join':
        if (!m.p || m.p.id === this.id) break;
        this.add(m.p); Chat.system(m.p.name + ' joined the server'); this.showCount();
        break;
      case 'leave': {
        const p = this.players.get(m.id);
        if (p) { Chat.system(p.name + ' left the server'); this.remove(p); this.showCount(); }
        break;
      }
      case 'look': {     // your look, changed on the website's Avatar Editor (server.js lookset): on you here at once
        if (!m.look || typeof m.look !== 'object') break;
        Account.look = m.look;
        Object.assign(Settings.data, Avatar.clean(m.look));
        Settings.save();
        const p = G.player;
        if (p && p.rig) {
          const team = G.state === 'match' && !Combat.ffa && TEAMS[p.team] ? TEAMS[p.team].shirt : null;     // (a team match: the team's shirt still)
          p.colors = Avatar.of(Settings.data);
          if (team) p.colors.shirt = team;
          Assets.colorRig(p.rig, p.colors); VM.setColors(p.colors);
          UI.makeIcons('fists');
        }
        if (!StudioPage.on) Chat.system('Your new look from the Avatar Editor is on.');
        break;
      }
      case 'me': {
        if (m.id === this.id) { if (m.name) G.player.name = m.name; break; }     // yours back (the name made unique)
        const p = this.players.get(m.id);
        if (p) { this.setInfo(p, m); if (Social.card && Social.card.id === p.id) Social.renderCard(); }
        break;
      }
      case 'snap': this.snap(m.p); break;
      case 'chat': this.onChat(m); break;
      case 'list': this.rooms = Array.isArray(m.rooms) ? m.rooms : []; this.max = m.max || this.max; UI.renderServers(); break;
      case 'sys': Chat.system(String(m.text || '')); break;
      case 'restart': this.restarting = true; break;       // the host is restarting the server (an update)
      // the pads and your match
      case 'pads': this.pads = m.q && typeof m.q === 'object' ? m.q : null; Lobby.onNetPads(); break;
      // (a match's messages are your own match's, or the one you're watching: you can't be in both)
      case 'mstart': Match.netQueue(m); break;
      // (parties: party.js)
      case 'party': Party.onParty(m); break;
      // (the Map Studio, and the maps made in it: studio.js, mapstore.js)
      case 'cmaps': MapStore.onList(m.l, m); break;
      case 'cmap': MapStore.onMap(m); break;
      case 'sd_list': case 'sd_open': case 'sd_op': case 'sd_cam': case 'sd_sel': case 'sd_who': case 'sd_saved': case 'sd_err': case 'sd_gone': case 'sd_hist': case 'sd_chat': case 'sd_reset': case 'sd_export': Studio.onNet(m); break;
      case 'pinvs': Party.onSays(m); break;
      case 'pin': Party.onInvite(m); break;
      case 'pinx': Party.onGone(m); break;
      case 'modemaps': ModeMaps.onNet(m.m, typeof m.by === 'string' ? m.by.slice(0, 40) : ''); break;
      case 'mvote': if (!Spec.on) Match.netVote(m); break;
      case 'mphase': if (Spec.on) Spec.netPhase(m); else Match.netPhase(m); break;
      case 'mload': { const p = this.players.get(m.id); if (p) this.setLoad(p, m.l); break; }
      // (the lobby's own fights, server.js lobbyHit: an admin's weapons there)
      case 'lload': { const p = this.players.get(m.id); if (p) this.setLobbyLoad(p, m.l); break; }
      case 'ldmg': Lobby.netDamage(m); break;
      case 'lkill': Lobby.netKill(m); break;
      case 'rep': GameMenu.onReported(m); break;          // (a report you sent: gamemenu.js)
      case 'mdmg': if (Spec.on) Spec.netDamage(m); else Match.netDamage(m); break;
      case 'mkill': if (Spec.on) Spec.netKill(m); else Match.netKill(m); break;
      case 'mspawn': if (Spec.on) Spec.netSpawn(+m.id); else Match.netSpawn(+m.id, !!m.f); break;     // (FFA: back up, behind a shield)
      case 'rx': RbxGame.net(m); break;            // (a map's scripts, running on the server)
      // (the FFA server, ffa.js: what it's doing, its match to watch, someone joining it, a shield down, a pack taken,
      // how many watch whom)
      case 'ffa': FFA.onState(m); break;
      case 'fwatch': FFA.onWatch(m); break;
      case 'madd': Match.netAdd(m); break;
      case 'mshield': Match.netShield(m); break;
      case 'mtake': Drops.netTake(m); break;
      case 'meyes': FFA.eyes = m.e && typeof m.e === 'object' ? m.e : {}; break;
      case 'mgone': if (Spec.on) Spec.netGone(m.id); else Match.netGone(m.id); break;
      case 'mend': if (Spec.on) Spec.netEnd(m); else Match.netEnd(m); break;
      case 'fx': this.onFx(m); break;
      case 'ping': this.send({ t: 'pong', k: m.k }); this.onPings(m.l); break;
      case 'mm': Menus.onSearch(m); break;          // the PLAY queue
      // (the PLAY queue took you out of your private server for a public match: back after it, Match.backToLobby)
      case 'psback': this.psBack = true; break;
      case 'soc': Social.onPush(m); break;         // friends, requests, gifts, private servers (social.js)
      case 'mclock': if (Spec.on) Spec.netClock(m); else Match.netClock(m); break;     // the match's clock, as asked (back from being hidden)
      case 'kick': this.onKick(m); break;          // your account joined from another game
      // the player card (social.js): watching someone's match, challenges
      case 'spec': Spec.onStart(m); break;
      case 'specx': Spec.onRefused(m); break;
      case 'pm': { const p = this.players.get(m.id); if (p) { p.m = m.m ? 1 : 0; if (Social.card && Social.card.id === p.id) Social.renderCard(); } break; }
      case 'duel': Social.duelIn(m); break;
      case 'duelx': Social.duelGone(m); break;
      case 'duels': Social.duelSays(m); break;
    }
  },
  onClose(e) {
    // (closed as kicked, with the message somehow lost on the way: kicked all the same)
    if (!this.kicked && e && e.code === 4001) this.onKick({});
    const was = this.online;
    this.ws = null; this.online = false; this.rooms = null; this.pads = null; this.hits.clear(); this.ping = 0;
    this.ps = null;                                // (psWant stays: reconnecting goes back in)
    Menus.onSearch({ st: null });                 // (a search can't go on without the server)
    Social.duelClear();                           // (nor a challenge)
    Party.clear();                                // (nor a party: the server's gone with it)
    if (StudioPage.on) StudioPage.lost();         // (the Studio's page: open again when it's back)
    if (Studio.on) Studio.leave(true);            // (nor the Map Studio: its map is the server's)
    if (Spec.on) Spec.stop(true);                 // nor watching a match
    if (this.match) Match.netLost(!!this.kicked); // a match can't go on without the server
    this.clear();
    RbxGame.rehome();                             // (and the lobby's scripts, this page's own from here)
    this.info(this.kicked ? 'Disconnected' : 'Singleplayer');
    if (G.uiOpen === 'servers') UI.closeServers();
    if (this.kicked) { this.kickScreen(); return; }   // (back on top of the lobby the match left for)
    if (this.updating) return;                     // reloading into the new build
    if (this.restarting) Chat.system('The server is restarting (maybe for an update). Reconnecting…');
    else if (was) Chat.system('Lost the connection to the server: playing offline. Trying to reconnect…');
    else if (!this.tries) Chat.system("Couldn't reach the game server: playing offline.");
    this.retryT = this.restarting ? 1 : was ? 2 : 5;
    this.restarting = false;
  },
  /** out of the game, as Roblox's: "Disconnected", why, (Error Code: N), and Leave (and Reconnect).
      Your account joined from another game (another device, or another tab), which has it now
      (server.js takeOver, Error Code 273): this game saves nothing more (Account.kick); Reconnect
      takes the account back. An admin's kick (267) or ban (600, until when, why: said here, in your
      own time and date): your save goes up as it is, and Leave only (a kick: come back from the
      website; a ban: it says when). Never reconnects by itself */
  onKick(m) {
    if (this.kicked) return;
    const kind = m.kind === 'kick' || m.kind === 'ban' ? m.kind : null, why = String(m.why || '').slice(0, 200);
    let text = String(m.text || 'Same account launched experience from different device. Reconnect if you prefer to use this device.');
    if (kind === 'kick') text = 'You were kicked from this experience' + (why ? ': ' + why : '.');
    if (kind === 'ban') {
      const until = +m.until || 0, days = Math.ceil((until - Date.now()) / 86400000);
      text = 'You\'re banned from this experience ' + (until ? 'until ' + new Date(until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
        + (days > 1 ? ` (${days.toLocaleString()} days)` : '') : 'for good') + '.' + (why ? ' Reason: ' + why : '');
    }
    this.kicked = { code: m.code | 0 || 273, title: String(m.title || 'Disconnected'), text, kind };
    this.wanted = false;
    if (kind) Account.saveNow(); else Account.kick();
    if (this.ws) this.ws.close();
    this.kickScreen();
  },
  /** the "Disconnected" message, over everything (again after the match goes: onClose) */
  kickScreen() {
    const k = this.kicked, el = $('kick');
    if (!k || !el) return;
    $('kick-t').textContent = k.title;
    $('kick-m').textContent = `${k.text} (Error Code: ${k.code})`;
    $('kick-leave').onclick = () => { location.href = '/home'; };      // (the website's home, as Roblox's app goes home)
    $('kick-again').onclick = () => this.rejoin();
    $('kick-again').classList.toggle('hidden', !!k.kind);
    el.classList.remove('hidden');
    G.uiOpen = 'kick';
    Input.keys = {}; Input.mouse.lmb = Input.mouse.rmb = false;
    Input.unlock();
    if (Chat.isTyping()) Chat.blur();
    const f = document.activeElement;              // (a text box elsewhere: let go of it)
    if (f && f !== document.body && f.blur && !f.closest('#kick')) f.blur();
  },
  /** Reconnect: the game opens again (with your save as it is now, from the game that had it) into
      the same server, and takes the account back: that other game is the one disconnected then */
  rejoin() {
    const b = $('kick-again');
    if (b.disabled) return;
    b.disabled = true; $('kick-leave').disabled = true;
    b.textContent = 'Reconnecting…';
    try { if (this.psWant) sessionStorage.setItem('wr-ps', JSON.stringify(this.psWant)); } catch (e) { /* ignore */ }
    try {
      const q = new URLSearchParams(location.search);
      if (this.room && !this.psWant) q.set('server', this.room); else q.delete('server');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    } catch (e) { /* ignore */ }
    location.reload();
  },
  /** a newer build is on the server: reload the page into it. Once a minute at most, so a mix-up
      can never turn into reloading over and over (then this page just plays on). */
  reloadForUpdate() {
    try {
      const last = +sessionStorage.getItem('wr-update-reload') || 0;
      if (Date.now() - last < 60000) return false;
      sessionStorage.setItem('wr-update-reload', String(Date.now()));
    } catch (e) { return false; }
    this.updating = true; this.wanted = false;
    try { if (this.psWant) sessionStorage.setItem('wr-ps', JSON.stringify(this.psWant)); } catch (e) { /* ignore */ }   // (back into your private server)
    if (this.ws) this.ws.close();
    Chat.system('The game was updated: loading the new version…');
    setTimeout(() => location.reload(), 1200);
    return true;
  },

  // ---------------------------------------------------------------- the others
  add(d) {
    const p = { id: d.id, name: '', colors: {}, wins: 0, kills: 0, w: d.w | 0, buf: [], agent: null, load: null };
    this.players.set(p.id, p);
    this.setInfo(p, d);
  },
  setInfo(p, d) {
    const name = String(d.name || 'Player');
    p.wins = d.wins | 0; p.kills = d.kills | 0; p.colors = d.colors || p.colors;
    // their username (logged in; null: a guest) and what they play on (the player list's icon)
    p.u = typeof d.u === 'string' && /^\w{1,20}$/.test(d.u) ? d.u : null;
    p.uid = Number.isInteger(d.uid) && d.uid > 0 ? d.uid : null;          // (their User ID)
    p.r = d.r === 'owner' || d.r === 'admin' ? d.r : null;                  // (the Owner or an admin: admin.js)
    p.dev = d.dev === 'phone' || d.dev === 'pad' ? d.dev : 'pc';
    if (Array.isArray(d.ll)) this.setLobbyLoad(p, d.ll);                    // (an admin's weapons in the lobby)
    if (d.m !== undefined) p.m = d.m ? 1 : 0;                              // in a match (then 'pm' says when it changes)
    const badge = [p.lv, p.sk, p.paint].join();
    p.lv = Math.max(1, d.lv | 0); p.sk = d.sk | 0;
    p.paint = typeof d.paint === 'string' && PAINT_BY_ID[d.paint] ? d.paint : null;
    const wraps = d.wraps && typeof d.wraps === 'object' ? d.wraps : {}, wrapsChanged = JSON.stringify(wraps) !== JSON.stringify(p.wraps || {});
    p.wraps = wraps;
    // (their charms and finishers: weapon -> look, only ones there are)
    const looks = (o, L) => { const r = {}; if (o && typeof o === 'object') for (const k in o) if (WEAPON_DEFS[k] && typeof o[k] === 'string' && Object.prototype.hasOwnProperty.call(L, o[k])) r[k] = o[k]; return r; };
    const charms = looks(d.charms, CHARM_LOOKS), charmsChanged = JSON.stringify(charms) !== JSON.stringify(p.charms || {});
    p.charms = charms; p.fins = looks(d.fins, FIN_LOOKS);
    if (p.agent && name !== p.name) this.dropAgent(p);          // a new name: rebuilt (name tag) next frame
    else if (p.agent) {
      const a = p.agent;
      Assets.colorRig(a.rig, p.colors);
      a.level = p.lv; a.streak = p.sk; a.paint = p.paint; a.wraps = p.wraps; a.charms = p.charms; a.fins = p.fins;
      if (badge !== [p.lv, p.sk, p.paint].join() && a.tagEl) { a.tagEl.remove(); a.tagEl = null; }     // (its tag is drawn again)
      if (wrapsChanged && a.weaponAtt) Progress.applyWrap(a.weaponAtt, Progress.wrapFor(a, a.weaponAtt.id));
      if (charmsChanged && a.weaponAtt) Charms.put(a.weaponAtt, Progress.charmFor(a, a.weaponAtt.id));
    }
    p.name = name;
    if (Social.card && Social.card.id === p.id) { Social.card.u = p.u; Social.card.uid = p.uid; Social.card.name = name; Social.renderCard(); }
  },
  /** everyone's ping in this server ([[id, ms]...]): yours, and the others' for the Tab board */
  onPings(l) {
    if (!Array.isArray(l)) return;
    for (const e of l) {
      if (!Array.isArray(e)) continue;
      if (e[0] === this.id) { this.ping = e[1] | 0; continue; }
      const p = this.players.get(e[0]);
      if (p) { p.ping = e[1] | 0; if (p.agent) p.agent.netPing = p.ping; }
    }
  },
  remove(p) { if (p.agent) this.dropAgent(p); this.players.delete(p.id); Social.duelLeft(p.id); },
  dropAgent(p) {                                                // rig, name tag and bubble go, and out of G.agents
    if (Match.spectate === p.agent) Match.spectate = null;
    if (Spec.target === p.agent) Spec.target = null;
    if (VM.watching === p.agent) VM.watch(null);
    p.agent.destroy(); p.agent = null;
  },
  clear() { for (const p of this.players.values()) if (p.agent) this.dropAgent(p); this.players.clear(); },

  /** the server's news of where the others are: [id, w, ts, ...state], only whoever moved (server.js).
      Each update is placed in time by when their game sent it (ts, their clock), not by when it got
      here: the trip's ups and downs made them bunch up and stall (smoothness, 2026-12-09) */
  snap(list) {
    if (!Array.isArray(list)) return;
    const now = performance.now();
    for (const e of list) {
      const p = Array.isArray(e) && e[0] !== this.id ? this.players.get(e[0]) : null;
      if (!p || e.length < 12 || typeof e[2] !== 'number') continue;
      const ts = e[2], b = p.buf, last = b[b.length - 1];
      if (last && ts <= last.ts) {
        if (last.ts - ts < 3000) continue;         // one you have (sent again for whoever just came), or late
        b.length = 0; p.off = undefined; p.needs = null;      // their game started over (a reload): a new clock
      }
      if (e[1] !== p.w) b.length = 0;              // went between the lobby, the range and a match: no gliding across
      p.w = e[1];
      // their clock to yours: (got - sent) at its smallest is a trip with no waiting in it. It may creep
      // up 2 ms a second, so a slower route takes over after a while
      const off = now - ts;
      p.off = p.off === undefined ? off : Math.min(off, p.off + (now - p.offT) * 0.002);
      p.offT = now;
      // how far behind them you must be for this update to be here in time: from the one before it
      // (their clock) to now. Their last 3 s of these, at about the worst, is how far behind they're
      // drawn (p.want): a steady connection stays close, a bumpy one gets the room it needs
      const prev = b[b.length - 1];
      if (prev) {
        const n = p.needs || (p.needs = []);
        n.push((now - p.off - prev.ts) / 1000);
        if (n.length > 60) n.shift();
        if (n.length >= 8) { const s = n.slice().sort((x, y) => x - y); p.want = clamp(s[Math.floor(s.length * 0.95)] + 0.012, NET_DELAY_MIN, NET_DELAY_MAX); }
      }
      b.push({ ts, t: ts / 1000, d: e.slice(3) });
      if (b.length > 30) b.shift();
    }
  },

  /** every frame: send yours; place and show the others who are in the lobby or your match with you */
  update(dt) {
    if (!this.enabled || !this.wanted) return;
    if (!this.ws) {
      if (this.tries < 30 && (this.retryT -= dt) <= 0) { this.tries++; this.retryT = 5; this.connect(); }
      return;
    }
    if (!this.online || StudioPage.on) return;          // (the Studio's page: the Studio sends its own)
    if ((this.sendT -= dt) <= 0) {
      // (kept on its beat: a frame that comes late doesn't push the next update later too)
      this.sendT = Math.max(this.sendT + NET_SEND, NET_SEND * 0.5);
      // (watching the FFA server's match, ffa.js: a spectator, not in its arena: hidden there till you Join)
      // (4: in the Map Studio, studio.js)
      this.send({ t: 's', w: G.state === 'lobby' ? 0 : G.state === 'range' ? 1 : G.state === 'studio' ? 4 : G.state === 'spec' || (G.state === 'match' && Match.watching) ? 3 : 2, d: this.state(), ts: Math.round(performance.now()),
        l: G.player.lives | 0, n: RbxGame.puts || undefined });          // (which body of yours it's of, how often a script on the server has moved it: server.js rbRow)
    }
    // each one drawn behind their newest update, on their own clock (snap), as far as their updates
    // have needed lately (p.want), eased there: a jump would hurry them along or hold them still
    const now = performance.now();
    for (const p of this.players.values()) {
      const want = p.want || NET_DELAY;
      p.dly = p.dly === undefined ? want : p.dly + clamp(want - p.dly, -0.02 * dt, 0.08 * dt);
      this.place(p, (now - (p.off || 0)) / 1000 - p.dly, dt);
    }
  },
  state() {
    const p = G.player, r = v => Math.round(v * 100) / 100;
    // (32: aiming down sights, so the others' games can show a scoped sniper's glint)
    // (64: empty-handed, picking weapons: ui.js pickBare)
    // (128: the RPG, the Bow or the Daggers in hand with nothing in it, so the others' games show it empty: place)
    // (256: a flashbang has your screen all white, so the others' games show your face lit up: FX.updateBlinds)
    const w = !p.unarmed && p.weapon, none = !!(w && w.proj && !(p.ammo[w.id] > 0));
    const f = (p.grounded ? 1 : 0) | (p.crouching ? 2 : 0) | (p.sliding ? 4 : 0) | (p.emote ? 8 : 0) | (p.alive ? 16 : 0) | (p.ads > 0.5 ? 32 : 0) | (p.unarmed ? 64 : 0) | (none ? 128 : 0)
      | (UI.flashT > FLASH_FADE ? 256 : 0);
    // (the last: where you look, which the body only turns toward; someone watching you sees through it)
    return [r(p.pos.x), r(p.pos.y), r(p.pos.z), r(p.vel.x), r(p.vel.y), r(p.vel.z), r(p.bodyYaw), Math.round(p.pitch * 1000) / 1000, f, p.slot | 0,
      Math.round(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)) * 1000) / 1000];
  },
  /** end of the frame: this frame's hits go out, one message per victim */
  flush() {
    if (!this.hits.size) return;
    for (const h of this.hits.values()) { h.n = Math.round(h.n * 100) / 100; this.send(h); }
    this.hits.clear();
  },
  inMatch(p) { return !!(this.match && Match.net && G.state === 'match' && this.match.ids.has(p.id)); },
  /** in the match you're watching from the lobby (spectate.js) */
  inWatch(p) { return !!(this.watch && G.state === 'spec' && this.watch.ids.has(p.id)); },
  /** this player's body where you are: the lobby (no weapon unless an admin's given themselves some: ll; hurt only
      by an admin's weapons there, server.js lobbyHit), your match (their team, their weapons) or the match you're
      watching. A new one when that changes. */
  ensureAgent(p) {
    const mt = this.inMatch(p) ? this.match : this.inWatch(p) ? this.watch : null;
    const ctx = mt ? (mt === this.watch ? 'w' : 'm') + mt.id : 'lobby';
    if (p.agent && p.agent.ctx !== ctx) this.dropAgent(p);
    if (p.agent) return p.agent;
    const r = mt && mt.roster.find(x => x.id === p.id);
    const colors = Object.assign({}, p.colors);
    if (r && !Combat.ffa && TEAMS[r.team]) colors.shirt = TEAMS[r.team].shirt;
    const ll = !mt && p.ll && p.ll.length ? p.ll : null;
    const a = p.agent = new Agent({ name: p.name, team: r ? r.team : 'lobby', kind: 'remote', colors, unarmed: !r, loadout: (r && p.load) || ll || undefined, wraps: p.wraps, charms: p.charms, fins: p.fins });
    a.ctx = ctx; a.netId = p.id; a.slotHold = 0;
    a.level = p.lv || 1; a.streak = p.sk || 0; a.paint = p.paint || null; a.netPing = p.ping || 0;
    a.invulnerable = false;            // (the lobby: Combat.canHurt says who)
    a.netHidden = !!r;
    const d = p.buf.length ? p.buf[p.buf.length - 1].d : null;
    if (d) a.spawn({ x: d[0], y: d[1], z: d[2], yaw: d[6] });
    return a;
  },
  /** a match is starting: everyone else in it gets their body now (the score bar lists them) */
  matchAgents() {
    for (const id of this.match.ids) {
      const p = this.players.get(id);
      if (!p) continue;
      const a = this.ensureAgent(p);
      if (!G.agents.includes(a)) G.agents.push(a);
    }
  },
  /** the body for a player id in your match (you: yours) */
  agentOf(id) {
    if (id === this.id) return G.player;
    const p = this.players.get(id);
    return p && p.agent && p.agent.ctx !== 'lobby' && G.agents.includes(p.agent) ? p.agent : null;
  },
  /** an admin's weapons in the lobby (server.js lobbyLoad): theirs in their hands there (none: empty hands) */
  setLobbyLoad(p, l) {
    if (!Array.isArray(l) || l.length > 9 || !l.every(isWeaponId)) return;
    p.ll = l.slice();
    const a = p.agent;
    if (!a || a.ctx !== 'lobby') return;
    if (p.ll.length) a.setLoadout(p.ll);
    else if (!a.unarmed) a.setUnarmed(true);
  },
  /** in the lobby with you (their body there) */
  inLobbyWith(p) { return G.state === 'lobby' && p.w === 0 && !!p.agent && p.agent.ctx === 'lobby'; },
  setLoad(p, l) {
    if (!Array.isArray(l) || l.length > 9 || !l.every(isWeaponId)) return;     // (an admin's: more or fewer than four, admin.js)
    p.load = l.slice();
    if (p.agent && p.agent.ctx !== 'lobby') p.agent.setLoadout(p.load);
  },
  /** your hit on someone in your match (sent at the end of the frame, see flush) */
  hit(victim, n, head, wid, tag) {
    if (!victim.netId) return;
    const h = this.hits.get(victim.netId) || { t: 'hit', v: victim.netId, n: 0, h: 0, w: wid, g: null };
    h.n += n; h.w = wid;
    if (head) h.h = 1;
    if (tag) h.g = tag;
    this.hits.set(victim.netId, h);
  },
  /** what the others in your match should see you do: a shot, a swing, a throw, a reload */
  fx(m) {
    // (the lobby too: an admin's weapons there, for everyone else in it: server.js)
    if ((this.match && Match.net && G.state === 'match') || (this.online && G.state === 'lobby' && Account.isAdmin())) { m.t = 'fx'; this.send(m); }
  },
  vec(v) { return [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100]; },
  onFx(m) {
    const p = this.players.get(m.id), a = p && p.agent;
    if (!a || !(this.inMatch(p) || this.inWatch(p) || this.inLobbyWith(p)) || a.netHidden || (!a.alive && m.k !== 'nade' && m.k !== 'proj' && m.k !== 'boom')) return;   // (a grenade can land after its thrower died; so can a rocket)
    if (m.k === 'shot') a.remoteShot(m.w, m.e);
    else if (m.k === 'melee') a.remoteMelee(m.w, !!m.h);
    else if (m.k === 'nade') a.remoteThrow(m.w, m.o, m.v, m.f);
    else if (m.k === 'rl') a.remoteReload();
    else if (m.k === 'proj') a.remoteProj(m.w, m.o, m.v, m.f, !!m.h);     // (the RPG, the Bow, the Daggers: projectiles.js)
    else if (m.k === 'draw') a.remoteDraw(m.w, !!m.h);
    else if (m.k === 'boom' && Array.isArray(m.o)) {          // (an admin's Explosive Hands: it throws you if you're in it, hurts no one)
      const at = new THREE.Vector3(+m.o[0] || 0, +m.o[1] || 0, +m.o[2] || 0);
      Combat.detonate({ owner: a, id: isWeaponId(m.w) ? m.w : 'fists', def: { radius: clamp(+m.f || 8, 1, 12), damage: 0 }, pos: at, only: G.player });
    }
  },
  place(p, rt, dt) {
    const inMatch = this.inMatch(p) || this.inWatch(p);
    if (!inMatch && !(G.state === 'lobby' && p.w === 0 && p.buf.length)) { if (p.agent) this.hide(p.agent); return; }
    const a = this.ensureAgent(p);
    if (!G.agents.includes(a)) G.agents.push(a);      // (entering the lobby or a match rebuilds G.agents)
    a.muzzleT -= dt; a.stepKick(dt);
    a.slotHold -= dt;
    // their reload, run here on its own clock (Agent.remoteReload): what's in their weapon goes in with it
    if (a.rl) { a.updateReload(dt); if (!a.rl) a.ammoFxT = 0.4; }
    a.ammoFxT = (a.ammoFxT || 0) - dt;
    // in your match but not in the arena yet (their game is a moment behind yours): kept for the
    // score bar, but not drawn and can't be hit
    a.netHidden = inMatch && (p.w !== 2 || !p.buf.length);
    if (a.netHidden) return;
    // between the two updates around rt; past the newest (the next one is late), carried on along
    // its velocity for 0.2 s. (It used to stop on the newest while an older one was still kept: a
    // late update froze them, then they jumped)
    const b = p.buf;
    while (b.length > 2 && b[1].t <= rt) b.shift();
    const N0 = b[b.length - 1], between = b.length > 1 && b[0].t <= rt && rt < N0.t;
    const S = between || rt < N0.t ? b[0] : N0;
    const A = S.d, B = between ? b[1].d : null;
    // (their look: where they aim, sent apart from the body's turn by newer games; an older one's body)
    const look = d => (d.length > 10 ? d[10] : d[6]);
    if (B) {
      // more than a few studs between two updates is a teleport (a new round's spawn): no gliding
      const far = Math.abs(B[0] - A[0]) + Math.abs(B[1] - A[1]) + Math.abs(B[2] - A[2]) > 10;
      const k = far ? 1 : clamp((rt - b[0].t) / Math.max(1e-3, b[1].t - b[0].t), 0, 1);
      a.pos.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
      a.bodyYaw = lerpAngle(A[6], B[6], k);
      // the look between the two as well (it stepped 15 times a second: watching them, the view jerked)
      a.yaw = lerpAngle(look(A), look(B), k); a.pitch = A[7] + (B[7] - A[7]) * k;
    } else {
      const e = clamp(rt - S.t, 0, 0.2);
      a.pos.set(A[0] + A[3] * e, A[1], A[2] + A[5] * e);
      a.bodyYaw = A[6];
      a.yaw = look(A); a.pitch = A[7];
    }
    const L = B || A, f = L[8];
    a.vel.set(L[3], L[4], L[5]);
    a.grounded = !!(f & 1); a.crouching = !!(f & 2); a.sliding = !!(f & 4);
    a.emote = f & 8 ? 'dance' : null;
    a.ads = f & 32 ? 1 : 0;
    a.netBlind = !!(f & 256);
    if (!inMatch) {                                  // in a match the server says who is alive
      const up = !!(f & 16);
      // (the lobby: up again after a death there (Lobby.netKill hid their body for the ragdoll))
      if (up && a.lgone) { a.lgone = false; a.hp = a.maxHp; a.rig.root.visible = true; }
      a.alive = up;
    }
    a.airTime = a.grounded ? 0 : a.airTime + dt;
    a.height = a.sliding ? SLIDE_HEIGHT : a.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
    // the weapon in their hands, from their newest update (a shot or a swing shows it at once and
    // holds it a moment: see Agent.remoteHold)
    const N = b[b.length - 1].d;
    // (the lobby: an admin with weapons there holds the one in their hands; anyone else, empty hands)
    const held = inMatch || !!(p.ll && p.ll.length);
    if (!held && !a.unarmed) a.setUnarmed(true);
    if (held && N.length > 8 && !!(N[8] & 64) !== !!a.unarmed) a.setUnarmed(!!(N[8] & 64));     // (picking weapons: empty hands)
    if (held && !a.unarmed && !(a.slotHold > 0) && N.length > 9) {
      const s = N[9] | 0;
      if (s >= 0 && s < a.loadout.length && s !== a.slot) a.equip(s, true);
    }
    // what's in their weapon by their own game's count (bit 128: nothing left; the RPG's rocket, the Bow's
    // arrow, the Daggers). It puts right what the shots and reloads seen here got wrong (a switch of theirs
    // too quick to be seen, joining after their shot), never while a reload or a shot of theirs is still on
    // its way here (ammoFxT), and only for the weapon the update is about
    if (held && !a.unarmed && a.weapon && a.weapon.proj && !a.rl && !(a.ammoFxT > 0) && N.length > 9 && (N[9] | 0) === a.slot) {
      const id = a.weapon.id, none = !!(N[8] & 128);
      if (none && a.ammo[id] > 0) a.ammo[id] = 0;
      else if (!none && !(a.ammo[id] > 0)) a.ammo[id] = a.weapon.mag;
    }
  },
  /** out of the lobby (theirs or yours): not drawn, no name tag (nor bubbles: Bubbles.update hides what isn't placed) */
  hide(a) {
    const i = G.agents.indexOf(a);
    if (i >= 0) G.agents.splice(i, 1);
    if (a.rig.root.visible) a.rig.root.visible = false;
    if (a.tagEl && a.tagShown !== false) { a.tagEl.classList.add('off'); a.tagShown = false; }
  },

  onChat(m) {
    const name = String(m.name || ''), text = String(m.text || '');
    if (!text) return;
    const mine = m.id === this.id;
    // (yours in a match: your team's colour; else the name colour they chose, or the usual one)
    const p = mine ? null : this.players.get(m.id), paint = mine ? Settings.data.paint : p && p.paint;
    if (p && p.u && Social.isBlocked(p.u)) return;       // someone you blocked: not their chat, nor their bubbles
    if (p && GameMenu.isMuted(p)) return;                // someone you muted (the Esc menu's People): the same, till you leave
    const col = mine && G.state === 'match' && TEAMS[G.player.team] ? TEAMS[G.player.team].ui
      : paint && PAINT_BY_ID[paint] ? PAINT_BY_ID[paint].color : nameColor(name);
    Chat.add(name, text, col);
    if (mine) G.player.say(text);
    else if (p && p.agent && G.agents.includes(p.agent)) p.agent.say(text);
    if (!mine) RbxGame.chatOf(m.id, text);
  }
};
