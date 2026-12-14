/* =====================================================================
   match.js — queue → map vote → pick weapons → rounds (first to 5)
   → results. Between rounds (or while dead) M re-opens the weapon pick.
   FFA is Rivals' instead: no rounds, one fight on a fixed timer, back up
   after going down, points for eliminations and assists, the most points
   wins (core.js FFA_TIME).
   Online (this.net, see net.js) the server runs the vote, the clock,
   the rounds and everyone's health; this follows what it says (net*).
   ===================================================================== */
'use strict';

/* The map vote works as in their video of Rivals (2026-12-08): every map plus Random, 10 s on
   the clock (in tenths); click a card to vote, click another to change it; each card shows who
   voted for it and its share; then only the winner stays, comes to the middle and shrinks away,
   and the match starts under a dark curtain (VOTE_REVEAL_MS: their video's 2 s or so; the
   server's pick phase counts it, server.js PHASE_MS). Choice 0 is Random, 1.. are MAPS.arenas. */
const VOTE_SECONDS = 10, VOTE_REVEAL_MS = 2000;
/* once everyone's voted, the vote's last seconds; the first round's countdown, after the weapon pick (quiet: no
   count sound); the later rounds' (their calls, 2026-12-14: "map pick should wait like 2 seconds count down after
   every choose map", "after all player pick weapons should wait 2 seconds instead 3 seconds ... first round remove
   countdown sound ... rest round just 3 seconds". Online the server's: server.js PHASE_MS) */
const VOTE_ALL_S = 2, FIRST_COUNT_S = 2, COUNT_S = 3;
/** online: when a phase the server just said ends, here (Date.now() time; ms: its length; the
    message took about half your ping to come). 0: it didn't say (the clock then counts frames) */
const netEnd = ms => (typeof ms === 'number' && ms >= 0 ? Date.now() + ms - (Net.ping || 0) / 2 : 0);
/** someone matched in to fill a place (a bot offline): a name and a look */
const _rcT = new THREE.Vector3(), _rcD = new THREE.Vector3();
/** a match's ID: six letters and digits */
function matchCode() { return Math.floor(Math.random() * 0x1000000).toString(16).toUpperCase().padStart(6, '0'); }
function botEntry() { return { name: Bots.name(), skin: pick(SKINS), shirt: pick(NPC_SHIRTS), pants: pick(PANTS) }; }

/** your four for a match: in a private server its own (any weapon there), else your loadout */
const matchLoadout = () => Net.ps ? Settings.data.psLoadout : Settings.data.loadout;
const _ss1 = new THREE.Vector3(), _ss2 = new THREE.Vector3();
/** the map a vote picked: choice `win` (0 = Random: the map `rs` picks). The same on every game */
function voteMap(win, rs) {
  const maps = MAPS.arenas;
  return win >= 1 && maps[win - 1] ? maps[win - 1] : maps[(rs >>> 0) % maps.length];
}

const Match = {
  mode: null, map: null, teams: [], scores: {}, round: 1, phase: 'none', phaseT: 0, roundTime: 0,
  bots: [], spectate: null, vote: null, results: null, roster: null, myTeam: 0,
  net: null, ready: false,       // online: your match (Net.match) / your weapons are picked
  endsAt: 0,                     // online: when this phase ends (Date.now() time, from the server's word): its clock runs to it

  // ------------------------------------------------------------ queue + vote
  /** a new vote. people: [{key, name, side (0 / 1; FFA: 0), colors, lv, dev}], you first */
  newVote(people, net) {
    return { opts: [{ id: 'random', name: 'Random' }].concat(MAPS.arenas), who: new Map(), people, me: people[0].key,
      t: VOTE_SECONDS, net: !!net, bots: [] };
  },
  /** station: QUEUE_STATIONS entry; myTeam: index of the pad the player stood on;
      roster: per-team arrays of the others ({name, skin, shirt, pants}; botEntry) */
  queue(station, myTeam, roster) {
    Menus.clearUi();                     // (the lobby's menus close: the match is starting)
    this.mode = station;
    this.code = matchCode();             // (the Tab board shows it; online it's the server's)
    this.myTeam = myTeam || 0;
    this.roster = roster;
    const S = Settings.data, people = [{ key: 'me', name: G.player.name, side: 0, colors: { skin: S.skin, shirt: S.shirt, pants: S.pants },
      lv: Progress.level().lv, dev: NET_DEV }];
    // (the others' level and device: their profile, the one their body gets in the match: Bots.make)
    roster.forEach((list, ti) => list.forEach(r => { const pr = Progress.botProfile(r.name);
      people.push({ key: r.name, name: r.name, side: station.ffa || ti === this.myTeam ? 0 : 1,
        colors: { skin: r.skin, shirt: r.shirt, pants: r.pants }, lv: pr.level, dev: pr.dev }); }));
    this.vote = this.newVote(people, false);
    // the others vote too, each at some moment in the 10 s
    this.vote.bots = people.slice(1).map(p => ({ key: p.key, at: rand(0.8, 8.5) }));
    G.uiOpen = 'vote';
    Input.unlock();
    UI.openVote(this.vote, station);
    Chat.system(`Match found: ${station.label}. Vote for a map!`);
  },
  castVote(i) {
    const v = this.vote;
    if (!v || v.t <= 0 || v.who.get(v.me) === i) return;
    v.who.set(v.me, i);
    Sfx.play('click', 0.8);
    if (v.net) Net.send({ t: 'vote', i });          // online the server counts (and says so: netVote)
    UI.updateVote(v);
  },
  updateVote(dt) {
    const v = this.vote;
    v.t = v.end ? (v.end - Date.now()) / 1000 : v.t - dt;        // (online: to the server's end of it)
    if (v.net) { UI.updateVote(v); return; }       // online the server picks the map (netVote)
    for (const b of v.bots) if (!b.done && VOTE_SECONDS - v.t >= b.at) { b.done = true; v.who.set(b.key, randInt(0, v.opts.length - 1)); Sfx.play('hover', 0.6); }
    UI.updateVote(v);
    // (everyone's voted: no waiting out the clock, its last VOTE_ALL_S counted down. Their calls, 2026-12-14)
    if (!v.allIn && v.who.size >= v.people.length) { v.allIn = true; v.t = Math.min(v.t, VOTE_ALL_S); UI.updateVote(v); }
    if (v.t <= 0) {
      const n = new Map();
      for (const i of v.who.values()) n.set(i, (n.get(i) || 0) + 1);
      const top = Math.max(0, ...n.values()), best = top ? [...n.keys()].filter(i => n.get(i) === top) : [0];
      this.endVote(pick(best), randInt(0, 1e9));
    }
  },
  /** the vote is over: choice `win` (0 = Random: the map `rs` picks) is shown, then played */
  endVote(win, rs, net) {
    const v = this.vote, maps = MAPS.arenas;
    const map = voteMap(win, rs);
    this.vote = null;
    UI.closeVote(v, win >= 1 && maps[win - 1] ? win : 0, map);
    // the reveal ends under the curtain, which also hides the map loading
    const still = () => (net ? Net.match === net && G.state === 'lobby' : G.state === 'lobby');
    setTimeout(() => {
      if (still()) UI.curtain(() => { UI.hideVote(); if (still()) this.start(map, net); });
    }, VOTE_REVEAL_MS - UI.CURTAIN_MS);
  },

  // ------------------------------------------------------------ online (the server's word)
  /** a station you stood on filled up: a match with the players on it, starting with a map vote */
  netQueue(m) {
    const st = QUEUE_STATIONS.find(s => s.id === m.st), roster = Array.isArray(m.roster) ? m.roster : [];
    const me = roster.find(r => r.id === Net.id);
    // a challenge taken (social.js) or a search that found a match while you were in the range or
    // watching someone's match: back to the lobby first, at once
    if (st && me && !this.vote && !Net.match) {
      if (G.uiOpen === 'picker') UI.closePicker(true);
      if (Spec.on) Spec.stop(true);                        // (the server took you off it: startMatch)
      else if (G.state === 'range') Range.backToLobby();
    }
    Social.duelClear();
    if (!st || !me || G.state !== 'lobby' || this.vote || Net.match) { Net.send({ t: 'mleave' }); return; }
    Menus.clearUi();
    this.code = String(m.code || '').replace(/[^\w]/g, '').slice(0, 8) || matchCode();
    const n = Net.match = { id: m.id, st, roster, team: me.team, ids: new Set(roster.filter(r => r.id !== Net.id).map(r => r.id)), sp: {}, off: 0 };
    // where everyone stands while picking: their place in their team (the server says it again every round)
    const per = {};
    roster.forEach((r, i) => { n.sp[r.id] = st.ffa ? i : (per[r.team] = (per[r.team] || 0) + 1) - 1; });
    for (const r of roster) { const p = Net.players.get(r.id); if (p) p.load = null; }
    this.mode = st; this.myTeam = 0; this.roster = null; this.ready = false;
    // you first, then your side, then theirs
    const look = c => ({ skin: (c && c.skin) || '#f5cd30', shirt: (c && c.shirt) || '#2f6fdb', pants: (c && c.pants) || '#2b3445' });
    // (level and device: the server's roster says; else what the lobby knew of them)
    const lvOf = r => r.id === Net.id ? Progress.level().lv : Math.max(1, r.lv | 0 || ((Net.players.get(r.id) || {}).lv | 0) || 1);
    const devOf = r => r.id === Net.id ? NET_DEV : ['pc', 'phone', 'pad'].includes(r.dev) ? r.dev : (Net.players.get(r.id) || {}).dev || 'pc';
    const people = roster.map(r => ({ key: r.id, name: r.name, side: st.ffa || r.team === me.team ? 0 : 1, colors: look(r.colors), lv: lvOf(r), dev: devOf(r) }))
      .sort((a, b) => (b.key === Net.id) - (a.key === Net.id) || a.side - b.side);
    this.vote = this.newVote(people, true);
    this.vote.end = netEnd(m.ms);
    G.uiOpen = 'vote';
    Input.unlock();
    Sfx.play('go', 0.7);
    UI.openVote(this.vote, st);
    Chat.system(`Match found: ${st.label}. Vote for a map!`);
  },
  /** who has voted for what ({v: [[id, choice]...]}), and at the end the winner ({win, rs}) */
  netVote(m) {
    const v = this.vote;
    if (!v || !v.net) return;
    if (Array.isArray(m.v)) {
      v.who = new Map(m.v.filter(e => Array.isArray(e) && v.people.some(p => p.key === e[0])).map(e => [e[0], clamp(e[1] | 0, 0, v.opts.length - 1)]));
      UI.updateVote(v);
    }
    // (the time it has left: shorter once everyone's voted. server.js PHASE_MS.voteAll)
    if (m.win === undefined && typeof m.ms === 'number') v.end = netEnd(m.ms);
    if (m.win !== undefined) {
      if (Net.match) Net.match.ph = { p: 'pick', r: 1, end: netEnd(m.ms) };
      this.endVote(m.win | 0, m.rs | 0, Net.match);
    }
  },
  /** the server's next phase. Kept (n.ph) even before the match is up here (the map still being
      revealed, maybe slowly in a hidden tab: start catches up to it then) */
  netPhase(m) {
    const n = Net.match;
    if (!n || !['countdown', 'fight', 'roundEnd', 'results'].includes(m.p)) return;
    if (m.p === 'countdown') { if (m.sp && typeof m.sp === 'object') n.sp = m.sp; n.off = m.off | 0; }
    n.ph = { p: m.p, r: m.r | 0 || 1, end: netEnd(m.ms), sc: m.sc && typeof m.sc === 'object' ? m.sc : null, win: m.win || null, mw: m.mw || null, ff: !!m.ff };
    this.netSync();
  },
  /** this game catches up to the server's phase (n.ph): the next one as it comes, or the ones it
      missed (a match that came up late). The clock runs to the server's end of the phase, frames
      or none (a minimized window draws none), so it's the same on everyone's screen */
  netSync() {
    const n = this.net, s = n && n.ph;
    if (!s || n !== Net.match || G.state !== 'match') return;
    this.endsAt = s.end;
    if (s.sc) for (const t of this.teams) this.scores[t] = s.sc[t] | 0;
    if (s.p === this.phase && s.r === this.round) { UI.updateScore(this); return; }
    const was = this.phase, sameRound = s.r === this.round;
    this.round = s.r;
    switch (s.p) {
      case 'countdown': this.ready = false; this.startRound(); break;
      case 'fight':
        if (!(was === 'countdown' && sameRound)) { this.ready = false; this.startRound(); }      // (its countdown was missed)
        this.beginFight();
        break;
      case 'roundEnd': this.endRound(s.win, s.mw); break;
      case 'results':
        this.matchWinner = s.mw;
        if (s.ff) Chat.system(Combat.ffa ? 'Everyone else left the match.' : 'The other team left the match.');
        UI.closePicker(true); UI.phasePill(null);
        this.finish();
        break;
    }
  },
  /** the server's clock for this phase, as asked (Net: back from being hidden, when what it said
      may have waited, so the end kept here could be late) */
  netClock(m) {
    const n = Net.match;
    if (!n || typeof m.ms !== 'number') return;
    const end = netEnd(m.ms);
    if (m.p === 'vote') { if (this.vote && this.vote.net) this.vote.end = end; return; }
    const s = n.ph;
    if (!s || s.p !== m.p || s.r !== (m.r | 0 || 1)) return;      // (that phase's message is still on its way)
    s.end = end;
    if (this.net === n) this.endsAt = end;
  },
  /** someone in the match was hit (the health is the server's) */
  netDamage(m) {
    if (!this.net || G.state !== 'match') return;
    const v = Net.agentOf(m.v), a = Net.agentOf(m.a), n = Math.max(0, +m.n || 0);
    if (!v) return;
    v.hp = clamp(+m.hp || 0, 0, v.maxHp);
    v.lastHitBy = a;
    v.taken += n;
    if (a && a !== v) { a.damage += n; v.hitters.add(a); }
    if (v === G.player) { UI.hurt(n, a); Sfx.play('hurt', 0.5); }
  },
  netKill(m) {
    if (!this.net || G.state !== 'match') return;
    const v = Net.agentOf(m.v), k = m.k ? Net.agentOf(m.k) : null;
    if (m.sc && typeof m.sc === 'object') for (const t of this.teams) this.scores[t] = m.sc[t] | 0;      // (FFA: the points it gave)
    if (!v || !v.alive) return;
    v.hp = 0;
    Combat.kill(v, k, isWeaponId(m.w) ? m.w : null, !!m.h, null, m.g === 'backstab' || m.g === 'direct' ? m.g : null);
    if (k === G.player && v !== G.player) UI.hitmarker(!!m.h, true);
  },
  /** someone left your match */
  netGone(id) {
    const n = Net.match;
    if (!n || !n.ids.has(id)) return;
    n.ids.delete(id);
    const p = Net.players.get(id);
    if (G.state !== 'match' || !this.net) return;
    if (p) {
      Chat.system(p.name + ' left the match');
      if (p.agent && p.agent.ctx !== 'lobby') Net.dropAgent(p);
    }
    UI.updateScore(this);
  },
  /** the server ended your match (it's over, or called off) */
  netEnd(m) {
    if (m && m.why) Chat.system(String(m.why));
    if (G.state === 'match' && this.net) { this.backToLobby(); return; }
    if (this.vote && this.vote.net) this.vote = null;
    if (G.uiOpen === 'vote') { UI.hideVote(); G.uiOpen = null; }       // (also between the vote and the match)
    Net.match = null;
  },
  /** the connection dropped (quiet: kicked, which says it all itself) */
  netLost(quiet) {
    if (G.state === 'match' && this.net) { if (!quiet) Chat.system('Lost the connection: the match is over.'); this.backToLobby(); }
    else this.netEnd(null);
  },

  // ------------------------------------------------------------ setup
  /** net: your online match (Net.match), or none for a match with bots */
  start(map, net) {
    this.net = net || null;
    Lobby.exit();
    G.uiOpen = null;
    G.state = 'match';
    this.map = map;
    World.load(map);
    FX.clearAll();
    const st = this.mode;
    const ffa = !!st.ffa;
    Combat.ffa = ffa;
    const p = G.player;
    const total = st.teams.reduce((a, b) => a + b, 0);
    this.teams = !ffa ? ['blue', 'red'] : net ? net.roster.map(r => r.team) : Array.from({ length: total }, (_, i) => 'ffa' + i);
    this.scores = {};
    for (const t of this.teams) this.scores[t] = 0;
    p.team = net ? net.team : ffa ? this.teams[0] : this.teams[this.myTeam];
    p.colors = { skin: Settings.data.skin, shirt: ffa ? Settings.data.shirt : TEAMS[p.team].shirt, pants: Settings.data.pants };
    Assets.colorRig(p.rig, p.colors);
    VM.setColors(p.colors);
    p.unarmed = false;
    p.setLoadout(matchLoadout());
    p.kills = p.deaths = p.damage = p.assists = p.taken = 0;
    G.agents = [p];
    this.bots = [];
    const ffaColors = ['#e84d4d', '#44c26b', '#f2b134', '#9b59b6', '#1fb5c9', '#ec6fb4'];
    // (each one looks as in the vote: their skin and pants; in teams the team's shirt)
    const make = (r, team, shirt) => {
      const b = Bots.make(team, 'bot', { name: r.name, shirt, skin: r.skin, pants: r.pants, skill: rand(0.15, 0.5) });
      this.bots.push(b); G.agents.push(b);
    };
    if (net) Net.matchAgents();        // online: everyone else is a real player, moved by their own game
    else if (ffa) {
      this.roster.flat().forEach((r, i) => make(r, this.teams[i + 1], r.shirt || ffaColors[i % ffaColors.length]));
    } else {
      this.roster.forEach((list, ti) => list.forEach(r => make(r, this.teams[ti], TEAMS[this.teams[ti]].shirt)));
    }
    this.round = 1;
    this.spectate = null;
    this.showcase = null;
    this.pointShown = false;
    this.matchWinner = null;
    this.ready = false;
    G.cam.mode = 'fp';
    UI.enterMatch(this);
    Chat.system(ffa ? `${st.label} on ${map.name}: the most points in ${FFA_TIME / 60} minutes wins (${FFA_KILL} for an elimination, ${FFA_ASSIST} for an assist).`
      : `${st.label} on ${map.name} — first to ${ROUNDS_TO_WIN} rounds wins.`);
    for (const b of this.bots) if (Math.random() < 0.45) setTimeout(() => Chat.botLine(b, 'start'), rand(400, 3500));
    // everyone stands at their spawn while picking weapons
    this.placeAll();
    World.prewarm();
    this.phase = 'pick';
    this.phaseT = 15;
    this.endsAt = 0;
    // picked: the round starts (online: once everyone has, or the server's clock runs out)
    UI.openPicker({ mode: 'match', timer: 15, onDone: () => {
      if (this.phase !== 'pick') return;
      if (this.net) { this.ready = true; Net.send({ t: 'ready', l: G.player.kit(matchLoadout()) }); }
      else this.startRound();
    } });
    if (net) this.netSync();
  },

  spawnsFor(team) {
    const sp = this.map.spawns;
    if (Combat.ffa) return sp.ffa;
    return team === 'blue' ? sp.a : sp.b;
  },

  placeAll() {
    if (this.net) {
      // online you place only yourself, on the spot the server gave you; the others' games place
      // them (here they just get back up)
      const p = G.player, list = this.spawnsFor(p.team);
      const s = list[((this.net.sp[Net.id] | 0) + (this.net.off | 0)) % list.length];
      p.spawn(s); p.roundKills = 0;
      G.cam.yaw = s.yaw; G.cam.pitch = 0;
      for (const a of G.agents) if (a !== p) { a.spawn({ x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.bodyYaw }); a.roundKills = 0; }
      return;
    }
    const used = {};
    // (FFA: spots in a row from a random one, as online: five in a row can't see each other, maps.js)
    const ffaSpawns = this.map.spawns.ffa, ffaOff = randInt(0, ffaSpawns.length - 1);
    let fi = 0;
    for (const a of G.agents) {
      let s;
      if (Combat.ffa) s = ffaSpawns[(ffaOff + fi++) % ffaSpawns.length];
      else {
        const list = this.spawnsFor(a.team);
        used[a.team] = (used[a.team] || 0);
        s = list[used[a.team]++ % list.length];
      }
      a.spawn(s);
      a.roundKills = 0;
      if (a.isPlayer) { G.cam.yaw = s.yaw; G.cam.pitch = 0; }
      if (a.ai) { a.ai.wp = null; a.ai.target = null; a.ai.nadeT = rand(4, 12); a.ai.wantNade = false; }
    }
  },

  startRound() {
    // (the first round's, straight after the weapon pick: shorter and quiet. VOTE_ALL_S's note)
    const first = this.phase === 'pick';
    FX.clearAll();
    const p = G.player;
    p.loadout = p.kit(matchLoadout()); p.baseN = 4;   // picks made between rounds apply now (an admin's spawned ones kept: admin.js)
    if (this.net) Net.send({ t: 'load', l: p.loadout.slice() });   // so the others see what you hold
    Progress.rollWraps();                        // (a weapon on Random wrap: a new one each round)
    this.placeAll();
    this.phase = 'countdown';
    this.phaseT = first ? FIRST_COUNT_S : COUNT_S;
    this.quietCount = first;
    // a picker still open stays open into the round (their ask, 2026-12-14: "keep the weapon pick menu on
    // even if the round start"; it had shut here): you're in the round, empty-handed till it shuts (the
    // others see you so: net.js), and once the fight's on you can walk about while you pick (update). Shut
    // early, the slots not picked keep their weapons (UI.pickerLive)
    if (G.uiOpen === 'picker') UI.pickerLive();
    this.roundTime = Combat.ffa ? FFA_TIME : 100;
    this.spectate = null;
    UI.spectating(null);
    UI.killerCard(null);
    // under the match bar (their video): "ROUND 3" through the countdown, and MATCH POINT if a
    // side can win the match this round (FFA: its one fight, and its rule)
    if (Combat.ffa) UI.roundBox('MOST POINTS WINS', 'FREE FOR ALL');
    else UI.roundBox('', 'ROUND ' + this.round);
    const point = !Combat.ffa && this.teams.some(t => this.scores[t] === ROUNDS_TO_WIN - 1);
    if (point !== !!this.pointShown || point) UI.matchPoint(point);
    this.pointShown = point;
    UI.updateScore(this);
    UI.renderHotbar(); UI.onWeaponChanged();
    if (!first) Sfx.play('count', 0.7);
    if (!Input.locked && G.uiOpen !== 'picker') Input.lock();
  },

  scoreLine() {
    if (Combat.ffa) return `Most points in ${FFA_TIME / 60} minutes wins`;
    const me = G.player.team, them = me === 'blue' ? 'red' : 'blue';
    return `${this.scores[me]} — ${this.scores[them]}`;
  },

  aliveTeams() {
    const set = new Set();
    for (const a of G.agents) if (a.alive) set.add(a.team);
    return [...set];
  },

  /** before the fight (picking, the countdown) and after the match: weapons stay down. You can
      still switch and inspect them (player.js) */
  holdFire() { return this.phase === 'pick' || this.phase === 'countdown' || this.phase === 'results'; },
  canRepick() { return this.phase === 'countdown' || this.phase === 'roundEnd' || (!G.player.alive && this.phase === 'fight'); },

  onKill(victim, killer, weaponId, head, tag, helped) {
    if (G.state !== 'match') return;
    UI.killfeed(killer, victim, weaponId, head, tag);
    // FFA: the points (online the server keeps them: netKill), and back up in a moment
    if (Combat.ffa && this.phase === 'fight') {
      if (!this.net) {
        if (killer && killer !== victim && this.scores[killer.team] !== undefined) this.scores[killer.team] += FFA_KILL;
        for (const h of helped || []) if (this.scores[h.team] !== undefined) this.scores[h.team] += FFA_ASSIST;
      }
      victim.backT = FFA_RESPAWN;
    }
    if (victim.isPlayer) {
      // through someone's eyes at once (their ask, 2026-12-09: it looked on from behind until you
      // switched): a teammate still up, else whoever got you, else anyone still up
      const mate = !Combat.ffa && G.agents.find(a => a !== victim && a.alive && !a.netHidden && a.team === victim.team);
      this.spectate = mate || (killer && killer !== victim && killer.alive && !killer.netHidden ? killer : null) || this.nextSpectate(0);
      UI.onPlayerDied(killer, weaponId);
      if (killer && killer.kind === 'bot' && Math.random() < 0.3) setTimeout(() => Chat.botLine(killer, 'kill'), rand(600, 1800));
    } else if (killer && killer.isPlayer && victim.kind === 'bot' && Math.random() < 0.25) {
      setTimeout(() => Chat.botLine(victim, 'died'), rand(700, 2000));
    }
    UI.updateScore(this);
    this.checkRoundEnd();
  },

  checkRoundEnd(timeout) {
    if (this.phase !== 'fight' || this.net) return;      // online the server says (netPhase)
    if (Combat.ffa) {                                     // (FFA: only the clock ends it)
      if (timeout) { const top = this.ffaOrder()[0]; this.endRound(top || null, top || null); }
      return;
    }
    const alive = this.aliveTeams();
    // (level: the time up with the teams even (as many up, as much health between them), or the last of every
    // team down together: a team picked at random takes it (their call, 2026-12-14). As server.js roundOver)
    const anyOf = l => l[Math.floor(Math.random() * l.length)] || null;
    let winner = null;
    if (alive.length === 1) winner = alive[0];
    else if (!alive.length) winner = anyOf([...new Set(G.agents.filter(a => a.team && a.kind !== 'npc' && a.kind !== 'dummy').map(a => a.team))]);
    else if (timeout) {
      const score = t => G.agents.filter(a => a.team === t && a.alive).reduce((s, a) => s + 1000 + a.hp, 0);
      const top = Math.max(...alive.map(score));
      winner = anyOf(alive.filter(t => score(t) === top));
    } else return;
    if (winner) this.scores[winner]++;
    this.endRound(winner, winner && this.scores[winner] >= ROUNDS_TO_WIN ? winner : null);
  },
  /** winner: the round's team (null: a draw); matchWinner: set when that round won the match */
  endRound(winner, matchWinner) {
    this.phase = 'roundEnd';
    this.phaseT = matchWinner ? 3.2 : 4;
    if (matchWinner) this.matchWinner = matchWinner;
    const mine = winner === G.player.team;
    Sfx.play(mine ? 'roundWin' : 'roundLose', 0.9);
    // "ROUND / WON" green, "ROUND / LOST" pink, a draw dark (FFA: who took it); it stays until the
    // next round's countdown (their video)
    const who = Combat.ffa && winner && !mine ? (G.agents.find(a => a.team === winner) || {}).name || '' : '';
    UI.phasePill(null);
    if (Combat.ffa) UI.roundBox('TIME\'S UP', !winner ? 'NO WINNER' : mine ? 'YOU WIN' : (who || 'THE TOP PLAYER').toUpperCase() + ' WINS', mine ? 'won' : 'lost');
    else if (!winner) UI.roundBox('ROUND', 'DRAW');
    else if (who) UI.roundBox(who.toUpperCase(), 'TOOK THE ROUND', 'lost');
    else UI.roundBox('ROUND', mine ? 'WON' : 'LOST', mine ? 'won' : 'lost');
    UI.matchPoint(false); this.pointShown = false;
    UI.updateScore(this);
  },
  beginFight() {
    // (a picker still open stays open: startRound)
    if (G.uiOpen === 'picker') UI.pickerLive();
    // no "FIGHT!" (their video): the round box goes, the clock pulses and runs; MATCH POINT stays a
    // moment longer
    this.phase = 'fight'; Sfx.play('go', 0.8); UI.phasePill(null);
    UI.roundBox(null); UI.clockGo();
    if (this.pointShown) setTimeout(() => { if (this.phase === 'fight' && G.state === 'match') UI.matchPoint(false); }, 1800);
  },

  update(dt) {
    const p = G.player;
    // online every clock runs to the server's end of its phase (the same on everyone's screen, even
    // after the window was minimized a while); with bots, frame by frame
    const left = this.net && this.endsAt ? (this.endsAt - Date.now()) / 1000 : null;
    const tick = t => (left !== null ? left : t - dt);
    // (the pick and the countdown run on the clock at the top, as in their video)
    if (this.phase === 'pick') {
      this.phaseT = tick(this.phaseT);
      UI.pickerTimer(this.phaseT);
      UI.phasePill(this.ready ? 'Waiting for the other players' : null);
      if (this.phaseT <= 0 && !this.net) this.startRound();      // (online: the server starts the round)
    } else if (this.phase === 'countdown') {
      const before = Math.ceil(this.phaseT);
      this.phaseT = tick(this.phaseT);
      const after = Math.ceil(this.phaseT);
      if (after !== before && after > 0 && !this.quietCount) Sfx.play('count', 0.7);
      UI.phasePill(null);
      UI.pickerTimer(this.phaseT);
      if (this.phaseT <= 0 && !this.net) this.beginFight();
    } else if (this.phase === 'fight') {
      this.roundTime = tick(this.roundTime);
      if (Combat.ffa) this.ffaStep(dt);
      if (this.roundTime <= 0) this.checkRoundEnd(true);
    } else if (this.phase === 'roundEnd') {
      this.phaseT = tick(this.phaseT);
      if (!this.matchWinner) UI.pickerTimer(this.phaseT + COUNT_S);      // picking goes on through the 3 s countdown
      if (this.phaseT <= 0 && !this.net) {
        UI.phasePill(null);
        if (this.matchWinner) { UI.closePicker(true); this.finish(); return; }
        this.round++;
        this.startRound();
      }
    } else if (this.phase === 'results') {
      this.results.t = tick(this.results.t);
      UI.resultsTimer(Math.ceil(this.results.t));
      if (this.results.t <= (this.net ? -3 : 0)) this.backToLobby();   // online the server ends it (this is in case it can't)
    }
    if (G.state !== 'match') return;
    // M: change weapons between rounds (applies at the next spawn; right away during the countdown)
    const canPick = this.canRepick();
    UI.swapBtn(canPick && !G.uiOpen);
    if (canPick && !G.uiOpen && !Chat.isTyping() && Input.pressed('Act:swap')) UI.openPicker({ mode: 'repick', key: 'Act:swap' });
    const frozen = this.phase === 'countdown' || this.phase === 'pick' || this.phase === 'results';
    // (set before the controls read Space this frame: jump() checks it. Picking stops you only till the fight's
    // on: then you can walk while you pick, PlayerCtl)
    p.frozen = frozen || (G.uiOpen === 'picker' && this.phase !== 'fight');
    PlayerCtl.update(dt);
    p.update(dt, p.frozen);
    for (const b of this.bots) Bots.updateMatchBot(b, dt, frozen);
    if (!p.alive) {
      if (Input.locked && !Input.dragLock) Input.unlock();      // (the cursor shows while you watch: Input.cursorFree)
      if (!this.spectate || !this.spectate.alive || this.spectate.netHidden) this.spectate = this.nextSpectate(0);
      const tap = UI.takeSpecTap();                             // (the bar's arrows)
      if (!G.uiOpen && (Input.mouse.lmbPressed || Input.pressed('Act:specNext') || tap > 0)) this.spectate = this.nextSpectate(1);
      if (!G.uiOpen && (Input.pressed('Act:specPrev') || tap < 0)) this.spectate = this.nextSpectate(-1);
    } else if (VM.watching) VM.watch(null);
    UI.spectating(p.alive ? null : this.spectate);      // every frame, so it goes once you're back in
    // your body: only in third person (emote); someone online who isn't in the arena yet: not at all
    const results = this.phase === 'results';
    if (results && this.showcase) this.showcase.bodyYaw = this.rcYaw;      // (a bot's aim would turn it)
    // (the one you watch through their eyes: not their body, you're inside it)
    for (const a of G.agents) a.animate(dt, a === p ? p.alive && (PlayerCtl.showBody() || results) : !a.netHidden && !VM.of(a));
    if (results) this.resultsCamera(dt);
    else if (p.alive) PlayerCtl.placeCamera(dt);
    else this.spectateCamera(dt);
    UI.updateScoreTimer(this);
  },

  // ------------------------------------------------------------ FFA
  /** who's down comes back up FFA_RESPAWN s later (with bots; online the server says when:
      netSpawn), and you see when */
  ffaStep(dt) {
    for (const a of G.agents) {
      if (a.alive || !(a.backT > 0)) continue;
      a.backT -= dt;
      if (a.backT <= 0 && !this.net) this.respawn(a);
    }
    const p = G.player;
    UI.phasePill(p.alive ? null : 'Back in ' + Math.max(1, Math.ceil(p.backT || 0)));
  },
  /** back up where nobody's near (you: with what you picked while down: M) */
  respawn(a) {
    a.backT = 0;
    if (a.isPlayer) {
      if (G.uiOpen === 'picker') UI.closePicker(true);     // (one opened while you were down: what you picked counts)
      const s = this.safeSpawn(a);
      a.loadout = a.kit(matchLoadout()); a.baseN = 4;
      Progress.rollWraps();                       // (a weapon on Random wrap: a new one each life)
      a.spawn(s);
      G.cam.yaw = s.yaw; G.cam.pitch = 0;
      if (this.net) Net.send({ t: 'load', l: a.loadout.slice() });
      this.spectate = null;
      UI.spectating(null); UI.killerCard(null); UI.phasePill(null);
      UI.renderHotbar(); UI.onWeaponChanged();
      if (!Input.locked && !G.uiOpen) Input.lock();               // (the cursor was free while you watched)
    } else if (a.kind === 'bot') {
      a.spawn(this.safeSpawn(a));
      if (a.ai) { a.ai.wp = null; a.ai.target = null; a.ai.nadeT = rand(4, 12); a.ai.wantNade = false; }
    } else a.spawn({ x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.bodyYaw });    // (online: their game puts them, net.js snaps them there)
    a.roundKills = 0;
    UI.updateScore(this);
  },
  /** the FFA spot none of the others who are up can see (their ask, 2026-12-14), farthest from them
      (a little shuffled: not always the same one); if every spot is seen, just the farthest */
  safeSpawn(a) {
    const list = this.map.spawns.ffa, others = G.agents.filter(o => o !== a && o.alive && !o.netHidden);
    let best = list[randInt(0, list.length - 1)], bestD = -Infinity;
    if (others.length) for (const s of list) {
      let d = Infinity, seen = false;
      for (const o of others) {
        d = Math.min(d, (o.pos.x - s.x) ** 2 + (o.pos.z - s.z) ** 2);
        if (!seen) seen = this.seesSpot(o, s);
      }
      d *= rand(0.8, 1.2);
      if (seen) d -= 1e7;
      if (d > bestD) { bestD = d; best = s; }
    }
    return best;
  },
  /** could o shoot someone standing on spot s: the bullet ray from their eyes to its head or chest */
  seesSpot(o, s) {
    const e = _ss1.set(o.pos.x, o.pos.y + o.height * 0.9, o.pos.z);
    for (const h of [2.1, 1.3]) {
      const d = _ss2.set(s.x - e.x, (s.y || 0) + h - e.y, s.z - e.z), L = d.length();
      if (L < 0.01 || World.raycast(e, d.divideScalar(L), L) >= L - 0.05) return true;
    }
    return false;
  },
  /** the standings: each one's side ('ffa3'), the most points first, then eliminations, then fewer deaths */
  ffaOrder() {
    const by = t => G.agents.find(a => a.team === t) || { kills: 0, deaths: 0 };
    return this.teams.filter(t => G.agents.some(a => a.team === t))
      .sort((x, y) => (this.scores[y] | 0) - (this.scores[x] | 0) || by(y).kills - by(x).kills || by(x).deaths - by(y).deaths);
  },
  /** online: someone is back up (the server's clock) */
  netSpawn(id) {
    if (!this.net || G.state !== 'match' || this.phase !== 'fight') return;
    const a = Net.agentOf(id);
    if (a && !a.alive) this.respawn(a);
  },

  /** called by the picker when the player confirms new weapons (pk: the picker that shut). One kept open
      into the fight (UI.pickerLive) gives you what you picked there and then */
  applyPicks(pk) {
    if (this.phase === 'countdown' || this.phase === 'pick' || (pk && pk.live && this.phase === 'fight' && G.player.alive)) {
      const p = G.player;
      p.setLoadout(matchLoadout());
      UI.renderHotbar(); UI.onWeaponChanged();
      if (this.net) Net.send({ t: 'load', l: p.loadout.slice() });
    }
  },

  nextSpectate(step) {
    const p = G.player;
    let pool = G.agents.filter(a => a.alive && !a.netHidden && a !== p && (Combat.ffa || a.team === p.team));
    if (!pool.length) pool = G.agents.filter(a => a.alive && !a.netHidden && a !== p);
    if (!pool.length) return null;
    const i = pool.indexOf(this.spectate);
    return pool[((i < 0 ? 0 : i + step) + pool.length) % pool.length];
  },

  /** out of the round: you watch a teammate through their own eyes, as in Rivals (their ask,
      2026-12-09): their arms and gun in front of you (main.js draws them; VM.watch), looking where
      they look. Always (their ask, 2026-12-09: it looked on from behind until you switched who you
      watch); only with nobody left to watch does the camera look on from behind */
  spectateCamera(dt) {
    const s = this.spectate, cam = World.camera, c = G.cam;
    const fp = !!s && s.alive && !s.netHidden && this.phase !== 'results';
    VM.watch(fp ? s : null);
    if (fp) { this.watchCamera(s, dt); return; }
    this.watchA = null;
    if (Math.abs(cam.fov - Settings.data.fov) > 0.01) { cam.fov = Settings.data.fov; cam.updateProjectionMatrix(); }
    // (the mouse turns it in PlayerCtl.update, the right button held: the cursor is free while you're out.
    // It was turned here as well, twice as fast as it should)
    c.pitch = clamp(c.pitch, -1.2, 1.2);
    const focus = s ? s.pos : G.player.pos;
    const pivot = new THREE.Vector3(focus.x, focus.y + 2.0, focus.z);
    const back = lookDir(c.yaw, c.pitch).negate();
    const d = Math.min(7, World.raycast(pivot, back, 7.3, true) - 0.3);
    cam.position.copy(pivot).addScaledVector(back, Math.max(1, d));
    cam.rotation.order = 'YXZ';
    cam.rotation.set(c.pitch, c.yaw, 0);
    cam.updateMatrixWorld();
  },

  /** through s's eyes (also the lobby's Spectate: spectate.js). Online their look comes with their
      place (net.js: where they aim, not where their body turns, which lags it and follows a slide)
      and is already smooth between updates, so it's eased only lightly; a bot turns in steps */
  watchCamera(s, dt) {
    const cam = World.camera, yaw = s.yaw, pitch = clamp(s.pitch || 0, -FP_PITCH_LIMIT, FP_PITCH_LIMIT);     // (as far up and down as they look)
    const eye = s.sliding ? SLIDE_EYE : s.crouching ? CROUCH_EYE : STAND_EYE;
    if (this.watchA !== s) {
      this.watchA = s; this.wYaw = yaw; this.wPitch = pitch; this.wEye = eye; this.wRoll = 0; this.wAds = 0;
    }
    const k = 1 - Math.exp(-dt * (s.kind === 'remote' ? 45 : 22));
    const ny = lerpAngle(this.wYaw, yaw, k), np = this.wPitch + (pitch - this.wPitch) * k;
    // the arms sway with the turn, as yours do with the mouse (VM.update reads it in pixels)
    const L = this.watchLook || (this.watchLook = { dx: 0, dy: 0 });
    L.dx = -Math.atan2(Math.sin(ny - this.wYaw), Math.cos(ny - this.wYaw)) / (ROBLOX_RAD_PER_PX * ROBLOX_MOUSE_DELTA);
    L.dy = -(np - this.wPitch) / (ROBLOX_RAD_PER_PX * ROBLOX_MOUSE_DELTA * 0.77);
    this.wYaw = ny; this.wPitch = np;
    this.wEye = damp(this.wEye, eye, 9, dt);
    this.wRoll = damp(this.wRoll, s.sliding ? PlayerCtl.SLIDE_ROLL : 0, 7, dt);
    PlayerCtl.stepImpact(dt);                 // (their shots kick the view: VM.play)
    cam.rotation.order = 'YXZ';
    cam.position.set(s.pos.x, s.pos.y + this.wEye, s.pos.z);
    cam.rotation.set(np + PlayerCtl.imP, ny, this.wRoll + PlayerCtl.imR);
    // their zoom when they aim (your field of view)
    const def = s.weapon, base = Settings.data.fov;
    this.wAds = damp(this.wAds, s.ads > 0.5 ? 1 : 0, 18, dt);
    const fov = lerp(base, def && def.adsFov ? base * def.adsFov : base, this.wAds);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  },

  finish() {
    const p = G.player;
    const won = this.matchWinner === p.team;
    this.phase = 'results';
    this.results = { t: 14, won };
    // a private server's matches count for nothing: stats, XP, your streak, tasks, contracts
    const counts = !Net.ps, st = Settings.data.stats;
    if (counts) {
      st.matches++; if (won) st.wins++;
      st.kills += p.kills; st.deaths += p.deaths;
      Settings.save();
    }
    Input.unlock();
    UI.swapBtn(false); UI.roundBox(null); UI.matchPoint(false); UI.killerCard(null);
    // the end screen (their video): the camera goes round the winner, who stops where they are
    // (still moving, the walk would cancel the dance) and dances, facing the way they were
    this.showcase = this.pickShowcase();
    this.rcT = 0;
    for (const a of G.agents) if (a.kind !== 'remote') { a.vel.x = 0; a.vel.z = 0; }
    if (this.showcase) {
      this.rcYaw = this.showcase.bodyYaw;
      if (this.showcase.isPlayer || this.showcase.kind === 'bot') this.showcase.emote = 'dance';
    }
    this.reward = counts ? Progress.onMatch(this, won) : null;      // XP, your level, your streak, contracts (the end screen shows it)
    if (counts) Tasks.onMatch(won);
    UI.showResults(this, won);
    for (const b of this.bots) if (Math.random() < 0.5) setTimeout(() => Chat.botLine(b, 'end'), rand(300, 3000));
  },

  /** who the end screen shows: the winning side's best who's still standing */
  pickShowcase() {
    const list = G.agents.filter(a => a.team === this.matchWinner && a.alive && !a.netHidden).sort((a, b) => b.kills - a.kills || b.damage - a.damage);
    return list[0] || null;
  },
  /** in front of the winner, a little to the side and going slowly round, looking at their chest */
  resultsCamera(dt) {
    const a = this.showcase, cam = World.camera;
    if (!a || !a.alive) { this.spectateCamera(dt); return; }
    this.rcT += dt;
    const ang = this.rcYaw + 0.5 + this.rcT * 0.1, h = a.height || STAND_HEIGHT;
    const target = _rcT.set(a.pos.x, a.pos.y + h * 0.62, a.pos.z);
    const dir = _rcD.set(-Math.sin(ang), 0.16, -Math.cos(ang)).normalize();
    const d = Math.min(h * 1.75, World.raycast(target, dir, h * 1.9, true) - 0.3);
    cam.position.copy(target).addScaledVector(dir, Math.max(1.2, d));
    cam.lookAt(target);
    cam.updateMatrixWorld();
  },

  leave() { this.backToLobby(); },

  /** results screen "Play again": same mode, same side, fresh players */
  playAgain() {
    if (this.net) { this.backToLobby(); Chat.system('Step on a pad to play again.'); return; }   // online: real players only
    const st = this.mode, my = this.myTeam;
    this.backToLobby();
    const roster = st.teams.map((n, i) => Array.from({ length: n - (i === my ? 1 : 0) }, () => botEntry()));
    setTimeout(() => this.queue(st, my, roster), 300);
  },

  backToLobby() {
    if (G.state !== 'match') return;
    if (this.net) {
      if (Net.match === this.net) { Net.send({ t: 'mleave' }); Net.match = null; }
      this.net = null;
    }
    this.ready = false;
    for (const b of this.bots) { Bots.release(b.name); b.destroy(); }
    this.bots = [];
    this.phase = 'none';
    this.matchWinner = null;
    this.showcase = null;
    G.player.emote = null;
    UI.cover();                         // (dark at once, lifting as the lobby comes in)
    UI.closePicker(true);
    UI.hideResults();
    UI.phasePill(null);
    Lobby.enter();
    Lobby.refreshStats();
    if (Net.psBack) { Net.psBack = false; if (Net.online && !Net.ps) Net.send({ t: 'psback' }); }     // (back to your private server)
  }
};
Combat.onKill.push((v, k, w, h, tag, helped) => Match.onKill(v, k, w, h, tag, helped));
