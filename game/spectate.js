/* =====================================================================
   spectate.js — watching someone's match from the lobby: the player
   card's Spectate, for someone who's in a match (their ask, 2026-12-09:
   it watched in third person; Rivals watches through their eyes). Their
   arms and gun in front of you, looking where they look
   (Match.watchCamera), the match bar on top. Click or E: the next one
   up, Q: the one before, Esc: back to the lobby.
   Online only. The server tells this game the match as it is now
   (server.js spec), then sends it the match's news (toMatch) and
   everyone's place (the room's snapshots), until the match ends or you
   stop (unspec). Nobody in the match can tell you're there.
   ===================================================================== */
'use strict';

const Spec = {
  on: false,          // watching (from the server's yes until you're back in the lobby)
  want: 0,            // the player you asked to watch (until the server answers)
  first: 0,           // ... and the one to look through as soon as their body is here
  target: null,       // whose eyes you're looking through
  team: null,         // their side: the match bar and the kill feed are theirs (UI.updateScore)
  m: null,            // the match, kept as Match keeps its own (UI reads the same fields)

  /** the card's Spectate: the server says yes (onStart) or why not (onRefused) */
  ask(p) {
    if (!Net.online || G.state !== 'lobby' || Match.vote || Net.match || this.on) return;
    this.want = p.id;
    Net.send({ t: 'spec', id: p.id });
    Sfx.play('click', 0.7);
  },
  onRefused(m) {
    this.want = 0;
    const say = String(m.why || 'You can\'t watch that match right now.').slice(0, 120);
    UI.toast(say);
    Chat.system(say);
  },
  /** the server's yes ({id, mid, code, st, win, rs, p, r, sc, mw, ms, roster}): the map comes in
      under the curtain */
  onStart(m) {
    const st = stationOf(m.st);
    const roster = Array.isArray(m.roster) ? m.roster.filter(r => r && Net.players.has(r.id) && typeof r.team === 'string') : [];
    const id = this.want || m.id;
    this.want = 0;
    if (!st || !roster.length || this.on || G.state !== 'lobby' || Match.vote || Net.match) { Net.send({ t: 'unspec' }); return; }
    Menus.clearUi(); Menus.stopSearch(true); Social.closeCard(); Social.closePop(); Social.stopWatch();
    const w = Net.watch = { id: m.mid, st, roster, ids: new Set(roster.map(r => r.id)) };
    for (const r of roster) if (Array.isArray(r.l)) Net.setLoad(Net.players.get(r.id), r.l);
    const M = this.m = {
      mode: st, map: voteMap(m.win | 0, m.rs | 0, ModeMaps.of(st, Array.isArray(m.maps) ? m.maps : null)), code: String(m.code || '').replace(/[^\w]/g, '').slice(0, 8),
      teams: st.ffa ? roster.map(r => r.team) : sidesOf(st), scores: {}, round: m.r | 0 || 1,
      phase: typeof m.p === 'string' ? m.p : 'pick', phaseT: 0, roundTime: 0, endsAt: netEnd(m.ms), matchWinner: m.mw || null, leaveAt: 0,
      up: new Map(roster.map(r => [r.id, { a: !!r.a, hp: +r.hp || 0 }]))       // who's up, until their bodies are here (enter)
    };
    for (const t of M.teams) M.scores[t] = (m.sc && m.sc[t]) | 0;
    this.on = true;
    UI.curtain(() => { if (this.on && Net.watch === w) this.enter(id); });
  },
  /** into the match's map: everyone in it gets their body (Net.place keeps them where their games say) */
  enter(id) {
    const M = this.m, w = Net.watch, p = G.player;
    Lobby.exit();
    G.uiOpen = null;
    G.state = 'spec';
    World.load(M.map);
    FX.clearAll(); Drops.clear();
    Combat.ffa = !!M.mode.ffa;
    // you aren't in it: your body stays out of sight and out of G.agents (VM.owner() then looks
    // through theirs)
    p.alive = false; p.emote = null; p.rig.root.visible = false; p.vel.set(0, 0, 0);
    G.agents = [];
    for (const r of w.roster) {
      const np = Net.players.get(r.id);
      if (!np) continue;
      const a = Net.ensureAgent(np);
      if (!G.agents.includes(a)) G.agents.push(a);
      a.kills = a.deaths = a.damage = a.assists = a.taken = 0;      // (what they do while you watch: the server doesn't keep them)
      this.setUp(a, M.up.get(r.id));
    }
    G.cam.mode = 'tp';                   // (the cursor stays free: a click picks who you watch)
    Input.unlock();
    this.target = null; this.first = id;
    this.team = (w.roster.find(r => r.id === id) || w.roster[0]).team;
    UI.enterSpec(M);
    World.prewarm();
    const who = Net.players.get(id);
    Chat.system(`Spectating ${who ? who.name + '\'s' : 'a'} match: ${M.mode.label} on ${M.map.name}. Click or E: next · Q: previous · Esc: back to the lobby.`);
  },
  /** a body up or out, as the server last said */
  setUp(a, s) {
    if (!s) return;
    if (!s.a) { a.alive = false; a.hp = 0; a.rig.root.visible = false; }
    else { if (!a.alive) a.spawn({ x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.bodyYaw }); a.maxHp = fullHp(); a.hp = clamp(s.hp || a.maxHp, 1, a.maxHp); }
  },

  /** back to the lobby. quiet: the server knows already (the match ended, or you're off to one of your own) */
  stop(quiet) {
    if (!this.on) return;
    this.on = false; this.want = 0; this.first = 0;
    if (!quiet && Net.online) Net.send({ t: 'unspec' });
    const w = Net.watch;
    Net.watch = null;
    VM.watch(null); Match.watchA = null;
    this.target = null;
    if (w) for (const id of w.ids) { const p = Net.players.get(id); if (p && p.agent && p.agent.ctx !== 'lobby') Net.dropAgent(p); }
    this.m = null;
    if (G.state !== 'spec') return;      // (stopped while the map was still coming in)
    UI.cover();
    FX.clearAll(); Drops.clear();
    UI.roundBox(null); UI.phasePill(null);
    Lobby.enter();
    Lobby.refreshStats();
  },

  /** whose eyes next: the ones up in turn, a side at a time (step 0: who you watch, or while
      they're out, someone on their side, else anyone) */
  next(step) {
    const pool = G.agents.filter(a => a.alive && !a.netHidden).sort((a, b) => (a.team > b.team) - (a.team < b.team) || a.netId - b.netId);
    if (!pool.length) return null;
    const cur = this.target, i = pool.indexOf(cur);
    if (i < 0) return (step === 0 && cur && pool.find(a => a.team === cur.team)) || pool[0];
    return pool[((i + step) % pool.length + pool.length) % pool.length];
  },

  // ------------------------------------------------------------ every frame (main.js)
  update(dt) {
    const M = this.m;
    if (!M) return;
    // the clock runs to the server's end of the phase (the same on everyone's screen)
    const left = M.endsAt ? Math.max(0, (M.endsAt - Date.now()) / 1000) : 0;
    if (M.phase === 'fight') M.roundTime = left; else M.phaseT = left;
    if (M.leaveAt && Date.now() >= M.leaveAt) { this.stop(); return; }    // (a moment after it's won)
    if (Combat.ffa && G.state === 'spec') Drops.update(dt);              // (an FFA server's packs: drops.js)
    // who you watch: the one you asked for as soon as they're here, then whoever you pick, and while
    // they're out, someone on their side
    const t = this.target;
    if (!(t && t.alive && !t.netHidden && G.agents.includes(t))) {
      const f = this.first && Net.agentOf(this.first);
      if (f && f.alive && !f.netHidden) { this.target = f; this.first = 0; } else this.target = this.next(0);
    }
    const tap = UI.takeSpecTap();                               // (the bar's arrows)
    if (!G.uiOpen && !Chat.isTyping()) {
      const fwd = Input.mouse.lmbPressed || Input.pressed('Act:specNext') || tap > 0, back = Input.pressed('Act:specPrev') || tap < 0;
      if (fwd || back) {
        this.first = 0;
        const n = this.next(fwd ? 1 : -1);
        if (n && n !== this.target) { this.target = n; Sfx.play('click', 0.5); }
      }
    }
    const s = this.target;
    if (s && s.team !== this.team) { this.team = s.team; UI.updateScore(M); }     // (their side's bar now)
    UI.spectating(s);
    // (the one you look through: not their body, you're inside it)
    for (const a of G.agents) a.animate(dt, !a.netHidden && !VM.of(a));
    if (s) {
      VM.watch(s);
      G.player.pos.copy(s.pos);          // (a blast by them shakes your view too: Combat.detonate)
      Match.watchCamera(s, dt);
    } else {
      VM.watch(null); Match.watchA = null;
      this.overview(dt);
    }
    UI.updateScoreTimer(M);
  },
  /** nobody up to look through (yet): the arena from above, going slowly round */
  overview(dt) {
    const cam = World.camera, sp = this.m.map.spawns, all = [].concat(sp.a || [], sp.b || [], sp.ffa || []);
    let x = 0, z = 0;
    for (const s of all) { x += s.x; z += s.z; }
    if (all.length) { x /= all.length; z /= all.length; }
    this.ovT = (this.ovT || 0) + dt * 0.08;
    cam.rotation.order = 'YXZ';
    cam.position.set(x + Math.sin(this.ovT) * 30, 22, z + Math.cos(this.ovT) * 30);
    cam.lookAt(x, 1.5, z);
    if (Math.abs(cam.fov - Settings.data.fov) > 0.01) { cam.fov = Settings.data.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  },

  // ------------------------------------------------------------ the match's news (net.js)
  netPhase(m) {
    const M = this.m;
    if (!M || !['pick', 'countdown', 'fight', 'roundEnd', 'results'].includes(m.p)) return;
    const round = m.r | 0 || M.round, fresh = m.p === 'countdown' && (round !== M.round || M.phase !== 'countdown');
    M.phase = m.p; M.round = round; M.endsAt = netEnd(m.ms);
    if (m.sc && typeof m.sc === 'object') for (const t of M.teams) M.scores[t] = m.sc[t] | 0;
    if (fresh) for (const s of M.up.values()) s.a = true;          // a new round: everyone's back up
    if (G.state !== 'spec') return;      // (the map is still coming in: enter() sets it up as it is now)
    switch (m.p) {
      case 'countdown':
        if (fresh) {
          FX.clearAll();
          for (const a of G.agents) { a.spawn({ x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.bodyYaw }); a.roundKills = 0; }
          Sfx.play('count', 0.7);
        }
        if (Combat.ffa) UI.roundBox('MOST POINTS WINS', 'FREE FOR ALL');
        else UI.roundBox('', 'ROUND ' + M.round);
        break;
      case 'fight': UI.roundBox(null); UI.clockGo(); Sfx.play('go', 0.8); break;
      case 'roundEnd': {
        // (as the one you watch sees it)
        const win = m.win || null, mine = win === this.team;
        const who = Combat.ffa && win && !mine ? (G.agents.find(a => a.team === win) || {}).name || '' : '';
        if (Combat.ffa) UI.roundBox('TIME\'S UP', !win ? 'NO WINNER' : (who || (G.agents.find(a => a.team === win) || {}).name || 'THE TOP PLAYER').toUpperCase() + ' WINS', mine ? 'won' : 'lost');
        else if (!win) UI.roundBox('ROUND', 'DRAW');
        else if (who) UI.roundBox(who.toUpperCase(), 'TOOK THE ROUND', 'lost');
        else UI.roundBox('ROUND', mine ? 'WON' : 'LOST', mine ? 'won' : 'lost');
        Sfx.play(mine ? 'roundWin' : 'roundLose', 0.7);
        break;
      }
      case 'results': {
        M.matchWinner = m.mw || null;
        const names = G.agents.filter(a => a.team === M.matchWinner).map(a => a.name);
        UI.roundBox(names.length ? names.join(' · ').toUpperCase() : 'MATCH', names.length ? (names.length > 1 ? 'WIN THE MATCH' : 'WINS THE MATCH') : 'OVER', 'won');
        M.leaveAt = Date.now() + 4000;
        break;
      }
    }
    UI.updateScore(M);
  },
  netClock(m) {
    const M = this.m;
    if (M && typeof m.ms === 'number' && m.p === M.phase) M.endsAt = netEnd(m.ms);
  },
  netDamage(m) {
    const M = this.m;
    if (!M) return;
    const s = M.up.get(m.v);
    if (s) s.hp = +m.hp || 0;
    if (G.state !== 'spec') return;
    const v = Net.agentOf(m.v), a = Net.agentOf(m.a), n = Math.max(0, +m.n || 0);
    if (!v) return;
    if (m.m > 0) v.maxHp = +m.m;
    v.hp = clamp(+m.hp || 0, 0, v.maxHp);
    if (a !== v) v.lastHitBy = a;
    v.taken += n;
    if (a && a !== v) { a.damage += n; v.hitters.add(a); }
  },
  netKill(m) {
    const M = this.m;
    if (!M) return;
    const s = M.up.get(m.v);
    if (s) { s.a = false; s.hp = 0; }
    if (m.sc && typeof m.sc === 'object') { for (const t of M.teams) M.scores[t] = m.sc[t] | 0; if (G.state === 'spec') UI.updateScore(M); }   // (FFA's points)
    if (G.state !== 'spec') return;
    Drops.addNet(m.dr);                                                  // (FFA: what they dropped)
    const v = Net.agentOf(m.v), k = m.k ? Net.agentOf(m.k) : null;
    if (!v || !v.alive) return;
    const wid = isWeaponId(m.w) ? m.w : null, tag = m.g === 'backstab' || m.g === 'direct' ? m.g : null;
    v.hp = 0;
    Combat.kill(v, k, wid, !!m.h, null, tag);
    UI.killfeed(k, v, wid, !!m.h, tag);
  },
  /** FFA: someone is back up (where their game puts them: net.js snaps them there) */
  netSpawn(id) {
    const M = this.m, s = M && M.up.get(id);
    if (!s) return;
    s.a = true; s.hp = 0;            // (0: full, setUp)
    if (G.state !== 'spec') return;
    const a = Net.agentOf(id);
    if (a) { this.setUp(a, s); UI.updateScore(M); }
  },
  /** someone left the match */
  netGone(id) {
    const w = Net.watch;
    if (!w || !w.ids.has(id)) return;
    w.ids.delete(id);
    if (this.m) this.m.up.delete(id);
    const p = Net.players.get(id);
    if (G.state !== 'spec') return;
    if (p) {
      Chat.system(p.name + ' left the match');
      if (p.agent && p.agent.ctx !== 'lobby') Net.dropAgent(p);
    }
    UI.updateScore(this.m);
  },
  /** the match is over (or was called off): back to the lobby */
  netEnd(m) {
    if (m && m.why) Chat.system(String(m.why));
    this.stop(true);
  }
};
