/* =====================================================================
   match.js — queue → map vote → pick weapons → rounds (first to 5)
   → results. Between rounds (or while dead) M re-opens the weapon pick.
   Online (this.net, see net.js) the server runs the vote, the clock,
   the rounds and everyone's health; this follows what it says (net*).
   ===================================================================== */
'use strict';

/** the same shuffle on every player's game (the online map vote's three maps) */
function seededShuffle(a, seed) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const Match = {
  mode: null, map: null, teams: [], scores: {}, round: 1, phase: 'none', phaseT: 0, roundTime: 0,
  bots: [], spectate: null, vote: null, results: null, roster: null, myTeam: 0,
  net: null, ready: false,       // online: your match (Net.match) / your weapons are picked

  // ------------------------------------------------------------ queue + vote
  /** station: QUEUE_STATIONS entry; myTeam: index of the pad the player stood on;
      roster: per-team arrays of the other players' names */
  queue(station, myTeam, roster) {
    this.mode = station;
    this.myTeam = myTeam || 0;
    this.roster = roster;
    const players = [Settings.data.name].concat(...roster);
    const pool = shuffle(MAPS.arenas.slice()).slice(0, 3);
    this.vote = { maps: pool, votes: new Array(pool.length).fill(0), mine: -1, t: 9,
      botVotes: players.slice(1).map(() => ({ at: rand(1, 7.5), done: false })) };
    G.uiOpen = 'vote';
    Input.unlock();
    UI.openVote(this.vote, station, players);
    Chat.system(`Match found: ${station.label}. Vote for a map!`);
  },
  castVote(i) {
    const v = this.vote;
    if (!v) return;
    if (v.net) { v.mine = i; Net.send({ t: 'vote', i }); Sfx.play('click', 0.8); UI.updateVote(v); return; }   // the server counts
    if (v.mine >= 0) v.votes[v.mine]--;
    v.mine = i; v.votes[i]++;
    Sfx.play('click', 0.8);
    UI.updateVote(v);
  },
  updateVote(dt) {
    const v = this.vote;
    v.t -= dt;
    if (v.net) { UI.updateVote(v); return; }       // online the server picks the map (netVote)
    for (const b of v.botVotes) {
      if (!b.done && v.t < 9 - b.at) { b.done = true; v.votes[randInt(0, v.votes.length - 1)]++; Sfx.play('hover', 0.6); }
    }
    UI.updateVote(v);
    if (v.t <= 0) {
      const max = Math.max(...v.votes);
      const best = v.votes.map((n, i) => (n === max ? i : -1)).filter(i => i >= 0);
      const win = v.maps[pick(best)];
      this.vote = null;
      UI.closeVote(win);
      setTimeout(() => this.start(win), 900);
    }
  },

  // ------------------------------------------------------------ online (the server's word)
  /** a station you stood on filled up: a match with the players on it, starting with a map vote */
  netQueue(m) {
    const st = QUEUE_STATIONS.find(s => s.id === m.st), roster = Array.isArray(m.roster) ? m.roster : [];
    const me = roster.find(r => r.id === Net.id);
    if (!st || !me || G.state !== 'lobby' || this.vote || Net.match) { Net.send({ t: 'mleave' }); return; }
    if (G.uiOpen === 'avatar') UI.closeAvatar();
    else if (G.uiOpen === 'servers') UI.closeServers();
    else if (G.uiOpen === 'menu') UI.toggleMenu(false);
    const n = Net.match = { id: m.id, st, roster, team: me.team, ids: new Set(roster.filter(r => r.id !== Net.id).map(r => r.id)), sp: {}, off: 0 };
    // where everyone stands while picking: their place in their team (the server says it again every round)
    const per = {};
    roster.forEach((r, i) => { n.sp[r.id] = st.ffa ? i : (per[r.team] = (per[r.team] || 0) + 1) - 1; });
    for (const r of roster) { const p = Net.players.get(r.id); if (p) p.load = null; }
    this.mode = st; this.myTeam = 0; this.roster = null; this.ready = false;
    this.vote = { maps: seededShuffle(MAPS.arenas.slice(), m.seed | 0).slice(0, 3), votes: [0, 0, 0], mine: -1, t: 9, botVotes: [], net: true };
    G.uiOpen = 'vote';
    Input.unlock();
    Sfx.play('go', 0.7);
    UI.openVote(this.vote, st, roster.map(r => r.name));
    Chat.system(`Match found: ${st.label}. Vote for a map!`);
  },
  /** the vote so far ({n}), or its result ({n, win}) */
  netVote(m) {
    const v = this.vote;
    if (!v || !v.net) return;
    if (Array.isArray(m.n)) { for (let i = 0; i < 3; i++) v.votes[i] = m.n[i] | 0; UI.updateVote(v); }
    if (m.win === undefined) return;
    const win = v.maps[m.win | 0] || v.maps[0], net = Net.match;
    this.vote = null;
    UI.closeVote(win);
    setTimeout(() => { if (net && Net.match === net && G.state === 'lobby') this.start(win, net); }, 900);
  },
  netPhase(m) {
    const n = this.net;
    if (!n || G.state !== 'match') return;
    if (m.sc && typeof m.sc === 'object') for (const t of this.teams) this.scores[t] = m.sc[t] | 0;
    if (m.r) this.round = m.r | 0;
    switch (m.p) {
      case 'countdown':
        if (m.sp && typeof m.sp === 'object') n.sp = m.sp;
        n.off = m.off | 0;
        this.ready = false;
        this.startRound();
        break;
      case 'fight': this.beginFight(); break;
      case 'roundEnd': this.endRound(m.win || null, m.mw || null); break;
      case 'results':
        this.matchWinner = m.mw || null;
        if (m.ff) Chat.system(Combat.ffa ? 'Everyone else left the match.' : 'The other team left the match.');
        UI.closePicker(true); UI.phasePill(null);
        this.finish();
        break;
    }
  },
  /** someone in the match was hit (the health is the server's) */
  netDamage(m) {
    if (!this.net || G.state !== 'match') return;
    const v = Net.agentOf(m.v), a = Net.agentOf(m.a), n = Math.max(0, +m.n || 0);
    if (!v) return;
    v.hp = clamp(+m.hp || 0, 0, v.maxHp);
    v.lastHitBy = a;
    if (a && a !== v) a.damage += n;
    if (v === G.player) { UI.hurt(n, a); Sfx.play('hurt', 0.5); }
  },
  netKill(m) {
    if (!this.net || G.state !== 'match') return;
    const v = Net.agentOf(m.v), k = m.k ? Net.agentOf(m.k) : null;
    if (!v || !v.alive) return;
    v.hp = 0;
    Combat.kill(v, k, isWeaponId(m.w) ? m.w : null, !!m.h, null, m.g === 'backstab' ? 'backstab' : null);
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
  /** the connection dropped */
  netLost() {
    if (G.state === 'match' && this.net) { Chat.system('Lost the connection: the match is over.'); this.backToLobby(); }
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
    p.setLoadout(Settings.data.loadout);
    p.kills = p.deaths = p.damage = 0;
    G.agents = [p];
    this.bots = [];
    const ffaColors = ['#e84d4d', '#44c26b', '#f2b134', '#9b59b6', '#1fb5c9', '#ec6fb4'];
    const make = (name, team, shirt) => {
      const b = Bots.make(team, 'bot', { name, shirt, skill: rand(0.15, 0.5) });
      this.bots.push(b); G.agents.push(b);
    };
    if (net) Net.matchAgents();        // online: everyone else is a real player, moved by their own game
    else if (ffa) {
      const names = this.roster.flat();
      names.forEach((n, i) => make(n, this.teams[i + 1], ffaColors[i % ffaColors.length]));
    } else {
      this.roster.forEach((names, ti) => names.forEach(n => make(n, this.teams[ti], TEAMS[this.teams[ti]].shirt)));
    }
    this.round = 1;
    this.spectate = null;
    this.matchWinner = null;
    this.ready = false;
    G.cam.mode = 'fp';
    UI.enterMatch(this);
    Chat.system(`${st.label} on ${map.name} — first to ${ROUNDS_TO_WIN} rounds wins.`);
    for (const b of this.bots) if (Math.random() < 0.45) setTimeout(() => Chat.botLine(b, 'start'), rand(400, 3500));
    // everyone stands at their spawn while picking weapons
    this.placeAll();
    World.prewarm();
    this.phase = 'pick';
    this.phaseT = 15;
    // picked: the round starts (online: once everyone has, or the server's clock runs out)
    UI.openPicker({ mode: 'match', timer: 15, onDone: () => {
      if (this.phase !== 'pick') return;
      if (this.net) { this.ready = true; Net.send({ t: 'ready', l: Settings.data.loadout.slice() }); }
      else this.startRound();
    } });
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
    const ffaSpawns = shuffle(this.map.spawns.ffa.slice());
    let fi = 0;
    for (const a of G.agents) {
      let s;
      if (Combat.ffa) s = ffaSpawns[fi++ % ffaSpawns.length];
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
    FX.clearAll();
    // a weapon picker opened before the countdown stays open through it and into the fight
    // (until you close it); what was picked in it counts this round
    if (UI.picker) UI.picker.closable = true;
    this.latePick = false;
    const p = G.player;
    p.loadout = Settings.data.loadout.slice();   // picks made between rounds apply now
    if (this.net) Net.send({ t: 'load', l: p.loadout.slice() });   // so the others see what you hold
    this.placeAll();
    this.phase = 'countdown';
    this.phaseT = 3;
    this.roundTime = 100;
    this.spectate = null;
    UI.spectating(null);
    UI.banner(`ROUND ${this.round}`, this.scoreLine());
    UI.updateScore(this);
    UI.renderHotbar(); UI.onWeaponChanged();
    Sfx.play('count', 0.7);
    if (!Input.locked && G.uiOpen !== 'picker') Input.lock();
  },

  scoreLine() {
    if (Combat.ffa) return `First to ${ROUNDS_TO_WIN} round wins`;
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

  onKill(victim, killer, weaponId, head, tag) {
    if (G.state !== 'match') return;
    UI.killfeed(killer, victim, weaponId, head, tag);
    if (victim.isPlayer) {
      this.spectate = killer && killer.alive ? killer : null;
      UI.onPlayerDied(killer);
      if (killer && killer.kind === 'bot' && Math.random() < 0.3) setTimeout(() => Chat.botLine(killer, 'kill'), rand(600, 1800));
    } else if (killer && killer.isPlayer && victim.kind === 'bot' && Math.random() < 0.25) {
      setTimeout(() => Chat.botLine(victim, 'died'), rand(700, 2000));
    }
    UI.updateScore(this);
    this.checkRoundEnd();
  },

  checkRoundEnd(timeout) {
    if (this.phase !== 'fight' || this.net) return;      // online the server says (netPhase)
    const alive = this.aliveTeams();
    let winner = null;
    if (alive.length <= 1) winner = alive[0] || null;
    else if (timeout) {
      const score = t => G.agents.filter(a => a.team === t && a.alive).reduce((s, a) => s + 1000 + a.hp, 0);
      alive.sort((x, y) => score(y) - score(x));
      winner = score(alive[0]) > score(alive[1]) ? alive[0] : null;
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
    const wname = !winner ? 'DRAW' : Combat.ffa ? ((G.agents.find(a => a.team === winner) || {}).name || '') + ' WINS THE ROUND' : (mine ? 'ROUND WON' : 'ROUND LOST');
    UI.banner(wname, this.scoreLine(), mine ? 'win' : 'lose');
    UI.updateScore(this);
  },
  beginFight() {
    // a picker opened before the fight stays open (as in Rivals): what you pick still counts
    // when you close it, as long as it has stayed open since the countdown
    if (G.uiOpen === 'picker') { this.latePick = true; UI.pickerLate(); }
    this.phase = 'fight'; Sfx.play('go', 0.8); UI.banner('FIGHT!', '', 'go'); UI.phasePill(null);
  },

  update(dt) {
    const p = G.player;
    if (this.phase === 'pick') {
      this.phaseT -= dt;
      UI.pickerTimer(this.phaseT);
      UI.phasePill(`${this.ready ? 'Waiting for the others' : 'Pick your weapons'} · ${Math.max(0, Math.ceil(this.phaseT))}`);
      if (this.phaseT <= 0 && !this.net) this.startRound();      // (online: the server starts the round)
    } else if (this.phase === 'countdown') {
      const before = Math.ceil(this.phaseT);
      this.phaseT -= dt;
      const after = Math.ceil(this.phaseT);
      if (after !== before && after > 0) Sfx.play('count', 0.7);
      UI.phasePill(`Starting in ${Math.max(1, after)}`);
      UI.pickerTimer(this.phaseT);
      if (this.phaseT <= 0 && !this.net) this.beginFight();
    } else if (this.phase === 'fight') {
      this.roundTime -= dt;
      if (this.roundTime <= 0) this.checkRoundEnd(true);
    } else if (this.phase === 'roundEnd') {
      this.phaseT -= dt;
      UI.phasePill(this.matchWinner ? 'Match over' : `Next round in ${Math.max(1, Math.ceil(this.phaseT))}`);
      if (!this.matchWinner) UI.pickerTimer(this.phaseT + 3);      // picking goes on through the 3 s countdown
      if (this.phaseT <= 0 && !this.net) {
        UI.phasePill(null);
        if (this.matchWinner) { UI.closePicker(true); this.finish(); return; }
        this.round++;
        this.startRound();
      }
    } else if (this.phase === 'results') {
      this.results.t -= dt;
      UI.resultsTimer(Math.ceil(this.results.t));
      if (this.results.t <= (this.net ? -3 : 0)) this.backToLobby();   // online the server ends it (this is in case it can't)
    }
    if (G.state !== 'match') return;
    // M: change weapons between rounds (applies at the next spawn; right away during the countdown)
    const canPick = this.canRepick();
    UI.prompt(canPick && !G.uiOpen ? '<b>M</b> Change weapons' : null);
    if (canPick && !G.uiOpen && !Chat.isTyping() && Input.pressed('KeyM')) UI.openPicker({ mode: 'repick', key: 'KeyM' });
    const frozen = this.phase === 'countdown' || this.phase === 'pick' || this.phase === 'results';
    PlayerCtl.update(dt);
    p.update(dt, frozen || G.uiOpen === 'picker');
    for (const b of this.bots) Bots.updateMatchBot(b, dt, frozen);
    if (!p.alive) {
      if (!this.spectate || !this.spectate.alive) this.spectate = this.nextSpectate(0);
      if (!G.uiOpen && (Input.mouse.lmbPressed || Input.pressed('KeyE'))) this.spectate = this.nextSpectate(1);
      if (!G.uiOpen && Input.pressed('KeyQ')) this.spectate = this.nextSpectate(-1);
    }
    UI.spectating(p.alive ? null : this.spectate);      // every frame, so it goes once you're back in
    // your body: only in third person (emote); someone online who isn't in the arena yet: not at all
    for (const a of G.agents) a.animate(dt, a === p ? p.alive && PlayerCtl.showBody() : !a.netHidden);
    if (p.alive) PlayerCtl.placeCamera(dt);
    else this.spectateCamera(dt);
    UI.updateScoreTimer(this);
  },

  /** called by the picker when the player confirms new weapons */
  applyPicks() {
    const late = this.latePick && this.phase === 'fight' && G.player.alive;
    this.latePick = false;
    if (this.phase === 'countdown' || this.phase === 'pick' || late) {
      const p = G.player;
      p.setLoadout(Settings.data.loadout);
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

  spectateCamera(dt) {
    const s = this.spectate, cam = World.camera, c = G.cam;
    if (Input.locked && !G.uiOpen) {
      c.yaw -= Input.mouse.dx * ROBLOX_RAD_PER_PX * Settings.data.sens;
      c.pitch = clamp(c.pitch - Input.mouse.dy * ROBLOX_RAD_PER_PX * 0.77 * Settings.data.sens, -1.2, 1.2);
    }
    const focus = s ? s.pos : G.player.pos;
    const pivot = new THREE.Vector3(focus.x, focus.y + 2.0, focus.z);
    const back = lookDir(c.yaw, c.pitch).negate();
    const d = Math.min(7, World.raycast(pivot, back, 7.3, true) - 0.3);
    cam.position.copy(pivot).addScaledVector(back, Math.max(1, d));
    cam.rotation.order = 'YXZ';
    cam.rotation.set(c.pitch, c.yaw, 0);
    cam.updateMatrixWorld();
  },

  finish() {
    const p = G.player;
    const won = this.matchWinner === p.team;
    this.phase = 'results';
    this.results = { t: 14, won };
    const st = Settings.data.stats;
    st.matches++; if (won) st.wins++;
    st.kills += p.kills; st.deaths += p.deaths;
    Settings.save();
    Input.unlock();
    UI.showResults(this, won);
    for (const b of this.bots) if (Math.random() < 0.5) setTimeout(() => Chat.botLine(b, 'end'), rand(300, 3000));
  },

  leave() { this.backToLobby(); },

  /** results screen "Play again": same mode, same side, fresh players */
  playAgain() {
    if (this.net) { this.backToLobby(); Chat.system('Step on a pad to play again.'); return; }   // online: real players only
    const st = this.mode, my = this.myTeam;
    this.backToLobby();
    const roster = st.teams.map((n, i) => Array.from({ length: n - (i === my ? 1 : 0) }, () => Bots.name()));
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
    UI.closePicker(true);
    UI.hideResults();
    UI.phasePill(null);
    Lobby.enter();
    Lobby.refreshStats();
  }
};
Combat.onKill.push((v, k, w, h, tag) => Match.onKill(v, k, w, h, tag));
