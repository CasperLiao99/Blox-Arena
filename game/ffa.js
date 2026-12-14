/* =====================================================================
   ffa.js — Free For All as a server of its own (their ask, 2026-12-14,
   their pictures of Rivals' for what goes where; the look is ours).
   PLAY's Free For All takes you into an FFA server (online the server's:
   server.js "FFA servers"; offline one made up here with bots in it:
   sim). It plays one match after another with everyone in it, FFA_WAIT s
   apart, each with its map vote and weapon pick as any match's. Coming
   in while one is on you watch it through someone's eyes: ← their name
   →, Quit (back to the server's own lobby) and Join (in at once, your own
   body, empty-handed while you pick your weapons, behind your shield). Down, a Respawn button fills up over FFA_RESPAWN s
   (full, it takes you back by itself); back up, a shield keeps you from
   harm for FFA_SHIELD s or till you move or attack, and while it's up M
   switches weapons. M at any other time in the fight asks Stay or Leave.
   The end: the winner up close with the top five round them (Skip), then
   the five in a row with their eliminations, deaths, assists and points,
   and Leave. Leaving anything is the FFA server's lobby; its panel there
   says what the server is doing, with Watch, Join and Leave FFA.
   ===================================================================== */
'use strict';

const SHIELD_CAP = 20;            // s: the most a shield lasts (picking weapons holds it; server.js FFA_SHIELD_MAX_MS)
const FFA_CLOSE_S = 6;            // s: the winner up close before the five in a row (Skip cuts it short)
const _fv1 = new THREE.Vector3(), _fv2 = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fUp = new THREE.Vector3(0, 1, 0);
const setTxt = (el, v) => { if (el && el._t !== v) { el.textContent = v; el._t = v; } };
const SHIELD_VS = 'varying vec3 vN; varying vec3 vV; varying vec3 vP;\n'
  + 'void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vP = position; gl_Position = projectionMatrix * viewMatrix * wp; }';
const SHIELD_FS = 'uniform float uT; uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n'
  + 'void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);\n'
  + '  float band = 0.5 + 0.5 * sin(vP.y * 10.0 - uT * 3.2 + sin(vP.x * 6.0 + uT * 0.8) * 1.4);\n'
  + '  float cell = 0.75 + 0.25 * sin(vP.x * 22.0 + uT * 1.3) * sin(vP.z * 22.0 - uT * 1.1) * sin(vP.y * 22.0 + uT);\n'
  + '  float a = (0.06 + f * 0.8 + band * 0.12 * (0.3 + f)) * cell * uA;\n'
  + '  gl_FragColor = vec4(uC * (0.7 + f * 0.8), a); }';

const FFA = {
  on: false,          // you're in an FFA server
  st: null,           // online: what the server last said of it ({ ph, end: Date.now() time, n, need })
  sim: null,          // offline: { bots: [{ name, skin, shirt, pants, team, kills, deaths, assists }], match: { map, end, scores } | null, at }
  eyes: {},           // online: how many watch each player ({ id: n }, server.js eyesOf)
  eyeId: -1,          // who you last told the server you look through
  el: null,
  end: null,          // the end screens while they're up

  dom() {
    if (this.el) return this.el;
    const E = this.el = {};
    for (const id of ['ffalobby', 'ffawatch', 'fw-join', 'fw-quit', 'fw-prev', 'fw-next', 'fw-n', 'fw-u', 'ffadead', 'fd-btn', 'fd-fill', 'fd-key', 'fd-sp',
      'eyes', 'eyes-n', 'ffaask', 'fa-stay', 'fa-leave', 'ffaend', 'fe-plates', 'fe-skip', 'fe-leave', 'fe-xp', 'shieldfx']) E[id] = $(id);
    E['fw-join'].onclick = () => this.joinGame();
    E['fw-quit'].onclick = () => this.toLobby();
    E['fw-prev'].onclick = () => { UI.specTap = -1; };
    E['fw-next'].onclick = () => { UI.specTap = 1; };
    E['fd-btn'].onclick = () => { if (!E['fd-btn'].classList.contains('wait')) Match.askRespawn(); };
    E['fa-stay'].onclick = () => this.closeAsk();
    E['fa-leave'].onclick = () => { this.closeAsk(true); this.toLobby(); };
    E.ffaask.addEventListener('mousedown', e => { if (e.target === E.ffaask) this.closeAsk(); });
    E['fe-skip'].onclick = () => this.skip();
    E['fe-leave'].onclick = () => this.toLobby();
    E.ffalobby.onclick = e => { const b = e.target.closest('[data-f]'); if (b) this.lobbyAct(b.dataset.f); };
    return E;
  },

  // ------------------------------------------------------------ into and out of the FFA server
  /** PLAY's Free For All (menus.js) */
  join() {
    if (G.state !== 'lobby' || Match.vote) return;
    if (this.on) { Chat.system('You\'re in the Free For All server.'); this.lobbyAct(this.live() ? 'watch' : ''); return; }
    if (Net.online) { Net.send({ t: 'ffa' }); return; }
    this.simStart();
  },
  /** online: the server you're in now (welcome): an FFA server or not */
  onWelcome(ffa) {
    const was = this.on;
    this.on = !!ffa; this.st = null; this.eyes = {}; this.eyeId = -1;
    if (this.on && !was) Chat.system(`Free For All server: a match every few minutes with everyone here (${FFA_TIME / 60} minutes, ${FFA_KILL} points an elimination). Watch the one that's on and Join it, or wait for the next.`);
    if (!this.on && was && G.state === 'lobby') Chat.system('Back from the Free For All server.');
    this.sim = null;
    this.lobbyPanel(true);
  },
  /** back to the game's own servers (the FFA lobby's Leave FFA) */
  leaveServer() {
    if (!this.on || G.state !== 'lobby') return;
    Sfx.play('click', 0.6);
    if (Net.online) { Net.send({ t: 'pub' }); return; }
    this.dropSim();
    UI.cover();
    Lobby.enter();
    Chat.system('Back from the Free For All server.');
  },
  /** offline: out of the made-up FFA server (another mode started from it: PLAY) */
  dropSim() {
    if (!this.sim) return;
    for (const b of this.sim.bots) Bots.release(b.name);
    this.sim = null; this.on = false;
    this.lobbyPanel();
  },
  /** online: what the server's doing ({ ph: 'idle' | 'wait' | a match's phase, ms, n, need }) */
  onState(m) {
    this.st = { ph: String(m.ph || 'idle'), end: Date.now() + Math.max(0, +m.ms || 0) - (Net.ping || 0) / 2, n: m.n | 0, need: m.need | 0 || 2 };
  },
  /** where the FFA server is: { ph, left (s), n, need } */
  state() {
    const now = Date.now();
    if (this.sim) {
      const s = this.sim;
      if (s.match && s.match.end) return { ph: 'fight', left: (s.match.end - now) / 1000, n: s.bots.length + 1, need: 2 };
      if (s.match) return { ph: 'vote', left: 0, n: s.bots.length + 1, need: 2 };
      return { ph: 'wait', left: (s.at - now) / 1000, n: s.bots.length + 1, need: 2 };
    }
    const s = this.st;
    return s ? { ph: s.ph, left: (s.end - now) / 1000, n: s.n, need: s.need } : { ph: 'idle', left: 0, n: 1, need: 2 };
  },
  /** a match on that can be watched or joined */
  live() { return ['pick', 'countdown', 'fight'].includes(this.state().ph); },

  // ------------------------------------------------------------ offline: an FFA server of bots
  /** offline: an FFA server made up here, 5 to 7 bots in it and a match already on (online you'd come in part-way too) */
  simStart() {
    const bots = [];
    for (let i = randInt(5, 7); i > 0; i--) bots.push(Object.assign(botEntry(), { team: 'ffa' + (bots.length + 1), kills: 0, deaths: 0, assists: 0 }));
    const gone = rand(0.25, 0.7) * FFA_TIME, scores = {};
    for (const b of bots) {
      b.kills = randInt(0, Math.round(gone / 35)); b.deaths = randInt(0, Math.round(gone / 40)); b.assists = randInt(0, Math.round(gone / 80));
      scores[b.team] = b.kills * FFA_KILL + b.assists * FFA_ASSIST;
    }
    this.sim = { bots, match: { map: pick(MAPS.arenas), end: Date.now() + (FFA_TIME - gone) * 1000, scores, you: null }, at: 0 };
    this.on = true;
    Sfx.play('go', 0.6);
    Chat.system(`Free For All server: a match every few minutes with everyone here (${FFA_TIME / 60} minutes, ${FFA_KILL} points an elimination). One's on: watch it and Join, or Quit to wait for the next.`);
    this.watch(false);
  },
  /** every frame: the made-up server's clock (its match ends while you're in its lobby too; then the next one) */
  simTick() {
    const s = this.sim;
    if (!s) return;
    const now = Date.now(), inIt = G.state === 'match' && Match.mode === FFA_STATION;
    if (s.match && s.match.end && now >= s.match.end && !inIt) { s.match = null; s.at = now + FFA_WAIT * 1000; }
    if (!s.match && !s.at) s.at = now + FFA_WAIT * 1000;
    if (!s.match && now >= s.at && G.state === 'lobby' && !Match.vote && G.uiOpen !== 'vote') this.simNext();
  },
  /** the next match, for everyone in the server (you too, wherever you are in its lobby): its map vote */
  simNext() {
    const s = this.sim;
    s.at = 0;
    for (const b of s.bots) b.kills = b.deaths = b.assists = 0;
    s.match = { map: null, end: 0, scores: {}, you: 'ffaP' };
    if (G.uiOpen) Menus.clearUi();
    Match.queue(FFA_STATION, 0, [s.bots.map(b => ({ name: b.name, skin: b.skin, shirt: b.shirt, pants: b.pants, team: b.team }))]);
  },
  /** out of the made-up server's match (to its lobby): it carries on without you, the bots as they were */
  simSave() {
    const s = this.sim, M = Match;
    if (!s || !s.match || M.mode !== FFA_STATION) return;
    if (M.phase === 'results' || M.phase === 'roundEnd') { s.match = null; s.at = Date.now() + FFA_WAIT * 1000; return; }
    s.match.map = M.map || s.match.map || pick(MAPS.arenas);
    s.match.scores = Object.assign({}, M.scores);
    if (!s.match.end) s.match.end = Date.now() + (M.phase === 'fight' ? M.roundTime : FFA_TIME) * 1000;
    if (G.player.team) s.match.you = G.player.team;
    for (const b of M.bots) {
      const e = s.bots.find(x => x.name === b.name);
      if (e) { e.kills = b.kills; e.deaths = b.deaths; e.assists = b.assists || 0; }
    }
  },

  // ------------------------------------------------------------ watching and joining
  /** the lobby's Watch (join: Join) */
  watch(join) {
    if (G.state !== 'lobby' || Match.vote) return;
    if (Net.online) { Net.send({ t: 'ffawatch', join: join ? 1 : 0 }); return; }
    const s = this.sim;
    if (!s || !s.match || !s.match.end) return;
    UI.curtain(() => { if (G.state === 'lobby' && this.sim === s && s.match) Match.live(s.match.map, null, s, join); });
  },
  /** online: the server put you in front of its match ('fwatch'): everything about it as it is now */
  onWatch(m) {
    if (!this.on || G.state === 'match' || Match.vote) { Net.send({ t: 'unspec' }); return; }
    if (Spec.on) Spec.stop(true);
    if (G.uiOpen === 'picker') UI.closePicker(true);
    if (G.state === 'range') Range.backToLobby();
    const roster = (Array.isArray(m.roster) ? m.roster : []).filter(r => r && typeof r.team === 'string' && (r.id === Net.id || Net.players.has(r.id)));
    const n = Net.match = { id: m.mid, st: FFA_STATION, roster, team: null, ids: new Set(roster.map(r => r.id)), sp: {}, off: 0, watch: true,
      ph: { p: String(m.p || 'fight'), r: m.r | 0 || 1, end: netEnd(m.ms), sc: m.sc && typeof m.sc === 'object' ? m.sc : null }, dr: m.dr };
    this.eyes = m.e && typeof m.e === 'object' ? m.e : {}; this.eyeId = -1;
    Match.code = String(m.code || '').replace(/[^\w]/g, '').slice(0, 8);
    const map = voteMap(m.win | 0, m.rs | 0), first = m.id | 0, join = !!m.join;
    Menus.clearUi(); Menus.stopSearch(true);
    UI.curtain(() => { if (Net.match === n && G.state !== 'match') { Match.live(map, n, null, join); if (first) Match.spectate = Net.agentOf(first) || Match.spectate; } });
  },
  /** Join (watching): in you go, once your weapons are picked */
  joinGame() {
    if (G.state !== 'match' || !Match.watching) return;
    Sfx.play('click', 0.8);
    if (Match.net) { if (!this.joinAsked) { this.joinAsked = true; setTimeout(() => { this.joinAsked = false; }, 1500); Net.send({ t: 'ffajoin' }); } return; }
    const s = this.sim;
    Match.joined(s && s.match && s.match.you || 'ffaP', s && s.match ? s.match.scores : null);
  },
  /** to the FFA server's lobby: Quit (watching), Stay or Leave's Leave, the end screen's Leave */
  toLobby() {
    if (G.state !== 'match') return;
    Sfx.play('click', 0.6);
    this.closeAsk(true);
    Match.backToLobby();
  },
  /** the lobby panel's buttons */
  lobbyAct(k) {
    if (k === 'watch') this.watch(false);
    else if (k === 'join') this.watch(true);
    else if (k === 'leave') this.leaveServer();
  },

  // ------------------------------------------------------------ the FFA server's lobby
  /** its panel (top middle): what the server's doing, and its buttons */
  lobbyPanel(force) {
    const E = this.dom(), show = this.on && G.state === 'lobby' && !G.uiOpen;
    E.ffalobby.classList.toggle('hidden', !show);
    if (!show) { this.lpKey = null; return; }
    const s = this.state(), live = ['pick', 'countdown', 'fight'].includes(s.ph), t = Math.max(0, Math.ceil(s.left));
    const line = s.ph === 'idle' ? `Waiting for players · ${Math.min(s.n, s.need)}/${s.need}`
      : s.ph === 'wait' ? `Next match in ${t}`
      : s.ph === 'vote' ? 'A match is starting: picking its map'
      : live ? `Match on · ${s.ph === 'fight' ? UI.fmtTime(s.left) + ' left' : 'starting'}`
      : 'The match is ending';
    const key = [s.ph, live].join();
    if (force || key !== this.lpKey) {
      this.lpKey = key;
      E.ffalobby.innerHTML = `<div class="fl-t"><span class="fl-dot"></span>FREE FOR ALL SERVER</div><div class="fl-s" id="fl-s"></div>`
        + `<div class="fl-b">${live ? '<button class="fl-btn" data-f="watch">Watch</button><button class="fl-btn go" data-f="join">Join</button>' : ''}`
        + '<button class="fl-btn dark" data-f="leave">Leave FFA</button></div>';
      this.lpLine = null;
    }
    if (line !== this.lpLine) { this.lpLine = line; const el = $('fl-s'); if (el) el.textContent = line; }
  },

  // ------------------------------------------------------------ every frame
  /** main.js, every frame wherever you are */
  frame(dt) {
    if (!this.on) { if (this.el && !this.el.ffalobby.classList.contains('hidden')) this.lobbyPanel(); return; }
    this.simTick();
    if (G.state === 'lobby') this.lobbyPanel();
    else if (this.el && !this.el.ffalobby.classList.contains('hidden')) this.el.ffalobby.classList.add('hidden');
  },
  /** Match.update, in the FFA server's match: the watching bar, the Respawn screen, the shield, the eye */
  matchHud(M, dt) {
    const E = this.dom(), p = G.player;
    const watching = M.watching && M.phase !== 'results';
    E.ffawatch.classList.toggle('hidden', !watching || G.uiOpen === 'picker');
    if (watching) {
      const s = M.spectate;
      const np = s && s.netId ? Net.players.get(s.netId) : null, u = np ? np.u : s && s.kind === 'bot' ? s.name.toLowerCase() : null;
      setTxt(E['fw-n'], s ? s.name : 'Nobody to watch yet');
      setTxt(E['fw-u'], u ? '@' + u : '');
      E['fw-join'].disabled = !['pick', 'countdown', 'fight'].includes(M.phase);
    }
    // down: Respawn, its bar filling to FFA_RESPAWN (then you're back by yourself); a moment first to see who got you
    const dead = !M.watching && !p.alive && M.phase === 'fight' && !M.joinPick && p.team;
    E.ffadead.classList.toggle('hidden', !dead || G.uiOpen === 'picker');
    if (dead) {
      const k = clamp(1 - (p.backT || 0) / FFA_RESPAWN, 0, 1);
      E['fd-fill'].style.width = (k * 100).toFixed(1) + '%';
      E['fd-btn'].classList.toggle('wait', (p.backT || 0) > FFA_RESPAWN - 1);
      setTxt(E['fd-key'], Binds.label('swap')); setTxt(E['fd-sp'], Binds.label('jump'));
    }
    // your shield: a blue shimmer round the screen's edge (others see a bubble round you)
    const shielded = p.alive && p.shieldT > 0;
    const op = shielded ? 0.75 + Math.sin(G.t * 6) * 0.25 : 0;
    if (Math.abs((this.sfxOp || 0) - op) > 0.01) { this.sfxOp = op; E.shieldfx.style.opacity = op.toFixed(2); }
    // the eye: how many are watching the one on your screen (you, when you're up)
    const target = M.phase === 'results' ? null : p.alive ? p : M.spectate;
    this.eyeOn(p.alive ? null : M.spectate);
    const n = !target ? 0 : M.net ? (this.eyes[target.isPlayer ? Net.id : target.netId] | 0) : target.isPlayer ? 0 : 1;
    E.eyes.classList.toggle('hidden', !n);
    if (n) setTxt(E['eyes-n'], String(n));
    this.updateShields(dt);
  },
  /** who you look through, told to the server (the eye counts) */
  eyeOn(a) {
    const id = a ? (a.isPlayer ? Net.id : a.netId || 0) : 0;
    if (Match.net && Net.online && id !== this.eyeId) { this.eyeId = id; Net.send({ t: 'eye', id }); }
  },
  /** out of the match: its bits go */
  clearHud() {
    const E = this.dom();
    for (const k of ['ffawatch', 'ffadead', 'eyes', 'ffaask']) E[k].classList.add('hidden');
    E.shieldfx.style.opacity = 0; this.sfxOp = 0;
    if (G.uiOpen === 'ffaask') G.uiOpen = null;
    this.hideEnd();
    for (const a of G.agents) this.dropBubble(a);
    this.eyeId = -1;
  },

  // ------------------------------------------------------------ shields
  /** a bubble round everyone shielded (you: only when your body shows, third person) */
  updateShields(dt) {
    for (const a of G.agents) {
      const on = a.alive && a.shieldT > 0;
      if (on && !a.bubble) {
        const mat = new THREE.ShaderMaterial({ vertexShader: SHIELD_VS, fragmentShader: SHIELD_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(0x63c6ff) } } });
        const m = new THREE.Mesh(this.bubbleGeo || (this.bubbleGeo = new THREE.SphereGeometry(1, 36, 24)), mat);
        m.renderOrder = 5;
        a.bubble = { m, k: 0 };
        a.rig.root.add(m);
      }
      const b = a.bubble;
      if (!b) continue;
      b.k = clamp(b.k + (on ? dt / 0.18 : -dt / 0.25), 0, 1);
      const h = a.height || STAND_HEIGHT;
      b.m.position.set(0, h * 0.5, 0);
      b.m.scale.set(1.25, h * 0.62, 1.25);
      b.m.material.uniforms.uT.value = G.t + a.id;
      b.m.material.uniforms.uA.value = b.k * (0.85 + Math.sin(G.t * 5 + a.id) * 0.15);
      if (!on && b.k <= 0) this.dropBubble(a);
    }
  },
  dropBubble(a) {
    if (!a.bubble) return;
    a.rig.root.remove(a.bubble.m);
    a.bubble.m.material.dispose();
    a.bubble = null;
  },

  // ------------------------------------------------------------ Stay or Leave
  /** M in the fight when you can't switch weapons (their ask, 2026-12-14): stay, or back to the FFA lobby */
  askLeave() {
    const E = this.dom();
    G.uiOpen = 'ffaask';
    Input.unlock();
    E.ffaask.classList.remove('hidden');
    Sfx.play('click', 0.6);
  },
  closeAsk(quiet) {
    const E = this.dom();
    if (E.ffaask.classList.contains('hidden')) return;
    E.ffaask.classList.add('hidden');
    if (G.uiOpen === 'ffaask') G.uiOpen = null;
    if (!quiet && G.state === 'match' && G.player.alive) Input.lock();
  },

  // ------------------------------------------------------------ the end
  /** the match is over (Match.finish): the winner up close with the others round them, then the five in a row. fs: the
      server's [id, eliminations, deaths, assists, points] for everyone in it (online) */
  showEnd(M, fs) {
    const E = this.dom();
    this.hideEnd();
    Drops.clear();          // (the packs left lying about: not in the winners' pictures)
    // everyone in it, the most points first (then eliminations, then fewer deaths)
    const rows = [];
    for (const a of G.agents) {
      if (!a.team || !M.teams.includes(a.team) || a.kind === 'npc' || a.kind === 'dummy') continue;
      const f = Array.isArray(fs) ? fs.find(e => Array.isArray(e) && e[0] === (a.isPlayer ? Net.id : a.netId)) : null;
      rows.push({ a, k: f ? f[1] | 0 : a.kills | 0, d: f ? f[2] | 0 : a.deaths | 0, as: f ? f[3] | 0 : a.assists | 0, pts: f ? f[4] | 0 : M.scores[a.team] | 0 });
    }
    rows.sort((x, y) => y.pts - x.pts || y.k - x.k || x.d - y.d);
    const win = rows.findIndex(r => r.a.team === M.matchWinner);
    if (win > 0) rows.unshift(rows.splice(win, 1)[0]);
    const top = rows.slice(0, 5);
    if (!top.length) return;
    // a clear spot on the map to stand them in, facing its most open way
    const spot = this.openSpot(M.map, top[0].a);
    const figs = top.map((r, i) => Object.assign(this.figure(r.a, i), { r }));
    this.end = { t: 0, close: true, spot, figs, M, plates: null };
    // (the close-up's camera: over whichever of the winner's shoulders has more room behind it, side 1 their right;
    // back: that room, so it never goes through a wall)
    const o = _fv2.set(spot.x, spot.y + 2.6, spot.z), fx = -Math.sin(spot.dir), fz = -Math.cos(spot.dir);
    const room = k => World.raycast(o, _fv1.set(-fx - fz * k * 0.3, 0, -fz + fx * k * 0.3).normalize(), 4, true);
    const rr = room(1), rl = room(-1);
    this.end.side = rr >= rl ? 1 : -1; this.end.back = Math.max(rr, rl);
    E.ffaend.className = 'in close';
    E['fe-plates'].innerHTML = '';
    E['fe-xp'].innerHTML = this.xpHtml(M.reward);
    this.placeFigs();
  },
  /** where to line them up: the FFA spot, and the way to face, with the most room: in front for the camera, to the
      sides for the row, a little behind (dir: the way they face, the camera's side) */
  openSpot(map, near) {
    const list = (map.spawns && map.spawns.ffa) || [];
    let best = null;
    const o = _fv1, d = _fv2, N = 16;
    for (const s of list.length ? list : [{ x: near.pos.x, y: near.pos.y, z: near.pos.z }]) {
      const L = [];
      // (at chest height and over the heads: a tree's top is in the way of the camera too)
      for (let i = 0; i < N; i++) {
        const ang = i / N * Math.PI * 2;
        d.set(-Math.sin(ang), 0, -Math.cos(ang));
        L.push(Math.min(World.raycast(o.set(s.x, (s.y || 0) + 1.6, s.z), d, 16, true), World.raycast(o.set(s.x, (s.y || 0) + 3.2, s.z), d, 16, true)));
      }
      for (let i = 0; i < N; i++) {
        const at = k => L[((i + k) % N + N) % N];
        // (room where they stand: ahead, and the two diagonals the close-up's others are on; to the sides for the row;
        // behind, a little either way, for the close-up's camera)
        const score = Math.min(at(0), 7) * 3 + (Math.min(at(1), 7) + Math.min(at(-1), 7)) * 1.2 + (Math.min(at(2), 6.5) + Math.min(at(-2), 6.5)) * 1.5
          + Math.min(at(N / 4), 5) + Math.min(at(-N / 4), 5) + Math.min(at(N / 2), 3.5) * 1.5 + Math.min(at(N / 2 + 1), 3.5) + Math.min(at(N / 2 - 1), 3.5);
        if (!best || score > best.score) best = { x: s.x, y: s.y || 0, z: s.z, dir: i / N * Math.PI * 2, score, front: at(0) };
      }
    }
    return best;
  },
  /** a stand-in of a (their look, their main weapon out) for the end screens: the winner's too up close (their picture
      #63: from behind, gun in hand); in the row the winner puts it away and dances (toRow) */
  figure(a, rank) {
    const rig = Assets.makeRig('r15', a.colors || {});
    Assets.setShadows(rig, true);
    const an = new Animator(rig);
    an.layer('base'); an.layer('upper');
    an.trackVisibility({ LeftItem: 0, GunMag: 1, GunPin: 1, RightGrip: 1 });
    const w = (a.loadout || []).find(id => WEAPON_CLIPS[id] && WEAPON_DEFS[id] && !WEAPON_DEFS[id].throwable && !WEAPON_DEFS[id].melee) || null;
    an.play('base', 'idle', { fade: 0 });
    let att = null;
    if (w) {
      an.play('upper', WEAPON_CLIPS[w].tp, { fade: 0 });
      att = attachWeapon(rig, w);
      Progress.applyWrap(att, Progress.wrapFor(a, w));
      for (const o of att.objects) o.traverse(m => { if (m.isMesh) m.castShadow = true; });
    }
    an.update(rand(0, 1)); an.apply();
    World.scene.add(rig.root);
    return { a, rig, an, att, rank, look: 0 };
  },
  /** close (their picture #63): the camera over the winner's shoulder, the winner facing the others, who stand in a
      loose arc in front, facing back. The row (#64): a shallow V facing the camera, #1 nearest, #2 and #4 to its left,
      #3 and #5 to its right, spaced so none stands in front of another. The others stand three-quarter on, turned out
      (their gun side-on, not pointed down the camera: it was a blob, 2026-12-15), the head turned back (look, endCamera).
      f: the open way (the row's camera is out there) */
  placeFigs() {
    const e = this.end, s = e.spot, f = { x: -Math.sin(s.dir), z: -Math.cos(s.dir) }, r = { x: f.z, z: -f.x };     // (r: the row camera's right)
    const at = e.close ? [[0, 0], [-1.6, 3.0], [1.7, 3.3], [-3.2, 4.4], [3.3, 4.7]] : [[0, 0], [-2.5, -0.8], [2.5, -0.8], [-4.8, -1.7], [4.8, -1.7]];
    e.figs.forEach((g, i) => {
      let [sx, sf] = at[i];
      // (close: the side away from the camera's shoulder spread wider, or its two stand one behind the other on screen)
      if (e.close && i) sx *= Math.sign(sx) === e.side ? 1.3 : 0.9;
      // (never in a wall or a tree: pulled in toward the winner till there's room)
      if (i) {
        const dx = r.x * sx + f.x * sf, dz = r.z * sx + f.z * sf, L = Math.hypot(dx, dz);
        const hit = World.raycast(_fv2.set(s.x, s.y + 1.5, s.z), _fv1.set(dx / L, 0, dz / L), L + 1, true);
        if (hit < L + 0.9) { const k = Math.max(0.35, (hit - 0.9) / L); sx *= k; sf *= k; }
      }
      g.rig.root.position.set(s.x + r.x * sx + f.x * sf, s.y, s.z + r.z * sx + f.z * sf);
      // (a rig faces -z: s.dir turns it to face f, and more of a turn swings it toward r. Close: the winner faces f, the
      // others back at them, so out is the other way round)
      const face = e.close ? (i === 0 ? s.dir : s.dir + Math.PI + Math.atan2(sx, sf) * 0.5) : s.dir - sx * 0.03;
      const turn = i === 0 ? 0 : Math.sign(sx) * 0.62 * (e.close ? -1 : 1);
      g.rig.root.rotation.y = face + turn;
      g.look = -turn * 0.85;
    });
  },
  skip() {
    const e = this.end;
    if (!e || !e.close) return;
    Sfx.play('click', 0.6);
    this.toRow();
  },
  /** the five in a row: their name plates and numbers come up under them */
  toRow() {
    const e = this.end, E = this.dom();
    e.close = false; e.t = Math.max(e.t, FFA_CLOSE_S);
    this.placeFigs();
    // (the winner puts the gun away and dances)
    const w = e.figs[0];
    if (w) { if (w.att) { detachWeapon(w.att); w.att = null; } w.an.stop('upper', 0); w.an.play('base', 'dance', { fade: 0.15 }); }
    E.ffaend.className = 'in row';
    const rk = i => ['#1', '#2', '#3', '#4', '#5'][i];
    E['fe-plates'].innerHTML = e.figs.map((g, i) => {
      const a = g.a, r = g.r, np = a.netId ? Net.players.get(a.netId) : null;
      const u = a.isPlayer ? (Account.user ? Account.user.name : null) : np ? np.u : a.kind === 'bot' ? a.name.toLowerCase() : null;
      const lv = Progress.badgeOf(a).lv;
      const box = (n, l) => `<div class="fe-st"><b>${n}</b><span>${l}</span></div>`;
      return `<div class="fe-pl r${i}${a.isPlayer ? ' me' : ''}" style="--i:${i}"><div class="fe-rk">${rk(i)}</div>`
        + `<div class="fe-nm">${Progress.badgeHtml(lv, 0)}<div class="fe-id"><b>${escapeHtml(a.name)}</b>${u ? `<span>@${escapeHtml(u)}</span>` : ''}</div><i class="dvb">${socSvg(UI.devOf(a), 'dv')}</i></div>`
        + `<div class="fe-sts">${box(r.k, 'Eliminations')}${box(r.d, 'Deaths')}${box(r.as, 'Assists')}</div><div class="fe-pts"><b>${r.pts}</b> Points</div></div>`;
    }).join('');
    Sfx.play('whoosh', 0.5);
  },
  /** Match.update in the end: the figures move, the camera shows them */
  endCamera(dt) {
    const e = this.end, cam = World.camera;
    if (!e) return;
    e.t += dt;
    if (e.close && e.t >= FFA_CLOSE_S) this.toRow();
    for (const g of e.figs) {
      g.an.update(dt); g.an.apply();
      if (g.look) { _fq.setFromAxisAngle(_fUp, g.look); g.rig.joints.Head.quaternion.premultiply(_fq); }
    }
    const s = e.spot, f = _fv1.set(-Math.sin(s.dir), 0, -Math.cos(s.dir)), w = e.figs[0].rig.root.position;
    const fov = 55;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (e.close) {
      // over the winner's right shoulder, a step back (their picture #63: the winner's head and shoulders low in the
      // middle, the others clear in front), pushing in slowly. It was a head's length behind, and the winner filled the
      // screen (2026-12-15). Never through a wall behind (e.back, measured once)
      // (over the shoulder showEnd picked: e.side, 1 their right)
      const k = Math.min(1, e.t / FFA_CLOSE_S), ease = k * k * (3 - 2 * k), rx = -f.z * e.side, rz = f.x * e.side;      // (rx, rz: toward that shoulder)
      const back = Math.max(1.2, Math.min(lerp(3.0, 2.4, ease), e.back - 0.35));
      cam.position.set(w.x - f.x * back + rx * 0.85, w.y + 3.3, w.z - f.z * back + rz * 0.85);
      cam.lookAt(w.x + f.x * 5 - rx * 0.3, w.y + 2.0, w.z + f.z * 5 - rz * 0.3);
    } else {
      // the five in a row (eased back from the close-up), low and looking up a little, their legs behind the plates
      const k = Math.min(1, (e.t - FFA_CLOSE_S) / 0.8), ease = 1 - Math.pow(1 - k, 3);
      const back = Math.min(lerp(4.4, 5.6, ease), Math.max(2.4, s.front - 0.4));
      cam.position.set(w.x + f.x * back, w.y + lerp(2.3, 1.7, ease), w.z + f.z * back);
      cam.lookAt(w.x - f.x * 1.5, w.y + 2.05, w.z - f.z * 1.5);
    }
    cam.updateMatrixWorld();
  },
  hideEnd() {
    const e = this.end;
    if (e) for (const g of e.figs) { World.scene.remove(g.rig.root); if (g.att) detachWeapon(g.att); }
    this.end = null;
    if (this.el) { this.el.ffaend.className = 'hidden'; this.el['fe-plates'].innerHTML = ''; }
  },
  /** the XP the match gave you, small, bottom left (joined players only) */
  xpHtml(rw) {
    if (!rw) return '';
    const up = rw.to.lv > rw.from.lv;
    return `<div class="fx-h"><span>Level ${rw.from.lv}${up ? ' → ' + rw.to.lv : ''}</span><b>+${rw.xp} XP</b></div><div class="fx-b"><i style="width:${(rw.to.into / rw.to.need * 100).toFixed(1)}%"></i></div>`;
  }
};
