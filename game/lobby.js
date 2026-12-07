/* =====================================================================
   lobby.js — the walk-around lobby (third person, no weapons):
   queue stations (one pad per team + a screen with the count), the
   shooting-range portal, the avatar booth, stats board, wandering players.
   ===================================================================== */
'use strict';

function makeLabel(text, o) {
  o = o || {};
  const font = (o.weight || 800) + ' ' + (o.size || 64) + 'px Fredoka, Inter, sans-serif';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 48, h = (o.size || 64) + 36;
  c.width = w; c.height = h;
  g.font = font;
  if (o.bg !== false) {
    g.fillStyle = o.bg || 'rgba(16,19,26,0.82)';
    const r = 22;
    g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.fill();
  }
  g.fillStyle = o.color || '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.stroke) { g.lineWidth = 8; g.strokeStyle = o.stroke; g.strokeText(text, w / 2, h / 2 + 3); }
  g.fillText(text, w / 2, h / 2 + 3);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false }));
  const hgt = o.height || 1.4;
  s.scale.set(hgt * w / h, hgt, 1);
  return s;
}

/** a flat panel with a canvas texture (signs, boards, queue screens) */
function makeBoard(w, h, draw, px) {
  const c = document.createElement('canvas');
  const k = px || 100;
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  draw(c.getContext('2d'), c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.userData = { canvas: c, tex, draw };
  return m;
}
function redrawBoard(m, draw) {
  const u = m.userData;
  (draw || u.draw)(u.canvas.getContext('2d'), u.canvas.width, u.canvas.height);
  u.tex.needsUpdate = true;
}

const Lobby = {
  npcs: [], decor: [], pads: [], kioskNear: false, statsBoard: null, myPad: null, bgT: 2,

  enter() {
    G.state = 'lobby';
    Combat.ffa = false;
    World.load(MAPS.lobby);
    FX.clearAll();
    const p = G.player;
    p.team = 'lobby';
    p.colors = { skin: Settings.data.skin, shirt: Settings.data.shirt, pants: Settings.data.pants };
    Assets.colorRig(p.rig, p.colors);
    VM.setColors(p.colors);
    p.loadout = Settings.data.loadout.slice();
    p.setUnarmed(true);
    p.spawn(MAPS.lobby.spawn);
    G.agents = [p];
    G.cam.mode = 'tp';
    G.cam.yaw = 0; G.cam.pitch = -0.2;
    G.cam.dist = G.cam.targetDist = G.cam.colDist = 6.25;
    Input.unlock();
    this.buildDecor();
    this.npcs = [];
    for (let i = 0; i < (Net.online ? 0 : 8); i++) {     // online, the people here are real
      const n = Bots.make('lobby', 'npc', { shirt: pick(['#e84d4d', '#4d7be8', '#44c26b', '#f2b134', '#9b59b6', '#f4f5f7', '#1f2937', '#ec6fb4']), unarmed: true });
      n.invulnerable = true;
      n.spawn({ x: rand(-22, 22), y: 0, z: rand(-8, 22), yaw: rand(0, 6.28) });
      this.npcs.push(n);
      G.agents.push(n);
    }
    this.myPad = null;
    if (Net.online) this.onNetPads();     // a station may be counting down already
    UI.enterLobby();
  },

  buildDecor() {
    this.decor = [];
    this.pads = [];
    const add = o => { World.mapGroup.add(o); this.decor.push(o); return o; };
    for (const st of QUEUE_STATIONS) {
      const sign = add(makeLabel(st.label, { size: 84, color: '#1b2030', bg: '#f4f5f7', height: 1.6 }));
      sign.position.set(st.x, 8.6, QUEUE_Z - 4.3);
      st.startT = 0;
      for (const pd of st.pads) {
        const w = st.ffa ? 5.4 : 4.4, h = 4.4;
        const pad = { st, def: pd, members: [], screen: null, key: '' };
        const scr = add(makeBoard(w, h, (g, W, H) => this.drawScreen(pad, g, W, H), 100));
        scr.position.set(pd.x, 4.6, QUEUE_Z - 4.45);
        pad.screen = scr;
        this.pads.push(pad);
      }
    }
    const title = add(makeLabel(GAME_TITLE, { size: 120, color: '#ffd24a', bg: false, stroke: '#1b2030', height: 3.0 }));
    title.position.set(0, 13.5, QUEUE_Z - 5);
    const k = LOBBY_KIOSK;
    const ks = add(makeLabel('AVATAR', { size: 64, color: '#1b2030', bg: '#ffb02e', height: 1.1 }));
    ks.position.set(k.x + 1, 6.4, k.z);
    const kp = add(makeLabel('Press E', { size: 40, height: 0.55 }));
    kp.position.set(k.x + 2.4, 3.0, k.z);
    const rp = RANGE_PORTAL;
    const rl = add(makeLabel('SHOOTING RANGE', { size: 60, color: '#fff', bg: '#1f6fb8', height: 1.1 }));
    rl.position.set(rp.x - 0.5, 9.4, rp.z);
    const rs = add(makeLabel('walk in to try every weapon', { size: 36, height: 0.5 }));
    rs.position.set(rp.x - 0.5, 8.4, rp.z);
    const board = add(makeBoard(8.4, 5.8, (g, w, h) => this.drawStats(g, w, h)));
    board.position.set(-46.05, 3.2, -8);
    board.rotation.y = Math.PI / 2;
    this.statsBoard = board;
    const credit = add(makeBoard(5.6, 2.6, (g, w, h) => {
      g.fillStyle = '#1b2030'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd24a'; g.font = 'bold 30px Inter, sans-serif'; g.fillText('Weapon models (sketchfab.com)', 20, 46);
      g.fillStyle = '#e7ebf2'; g.font = '18px Inter, sans-serif';
      g.fillText('"Low Poly AK-47" by Astrien — CC BY-NC 4.0', 20, 92);
      g.fillText('"Low Poly G17" by PureSaltt — CC BY 4.0', 20, 126);
      g.fillText('"Low-Poly Weapon Asset Pack" by r2detta — CC BY 4.0', 20, 160);
      g.fillText('(Sniper, Uzi, Shotgun, Revolver)', 20, 186);
      g.fillText('"Low-Poly M67" by TastyTony — CC BY 4.0', 20, 220);
    }));
    credit.position.set(-46.05, 1.6, 16);
    credit.rotation.y = Math.PI / 2;
  },

  drawScreen(pad, g, W, H) {
    const st = pad.st, pd = pad.def;
    const n = this.count(pad);
    g.fillStyle = '#0c1526'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(120,170,255,0.08)'; g.lineWidth = 2;
    for (let x = 0; x < W; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.lineWidth = 8; g.strokeStyle = pd.color;
    g.strokeRect(6, 6, W - 12, H - 12);
    g.fillStyle = '#ffffff'; g.font = 'bold 64px Fredoka, Inter, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(`${n}/${pd.size}`, 26, 22);
    g.font = '700 26px Inter, sans-serif'; g.fillStyle = pd.color; g.textAlign = 'right';
    g.fillText(st.ffa ? 'FREE FOR ALL' : (pd.team === 0 ? 'TEAM A' : 'TEAM B'), W - 26, 30);
    g.textAlign = 'left';
    const names = this.names(pad), mine = this.onIt(pad);
    g.font = '700 30px Inter, sans-serif';
    names.forEach((nm, i) => {
      g.fillStyle = mine === i ? '#ffd24a' : '#e7eefb';
      g.fillText(nm, 30, 110 + i * 44);
    });
    if (st.startT > 0) {
      g.fillStyle = 'rgba(12,21,38,0.85)'; g.fillRect(16, H - 96, W - 32, 76);
      g.fillStyle = '#7dffae'; g.font = 'bold 44px Fredoka, Inter, sans-serif'; g.textAlign = 'center';
      g.fillText('STARTING ' + Math.ceil(st.startT), W / 2, H - 84);
    } else if (n < pd.size) {
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = '600 24px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText('stand on the pad to join', W / 2, H - 52);
    }
  },
  // online the pads are the server's (Net.pads: player ids per pad); offline you plus made-up players
  netIds(pad) { const q = Net.pads && Net.pads[pad.st.id]; return (q && Array.isArray(q.p) && q.p[pad.def.team]) || []; },
  count(pad) { return Net.online ? this.netIds(pad).length : pad.members.length + (this.myPad === pad ? 1 : 0); },
  names(pad) {
    if (Net.online) return this.netIds(pad).map(id => id === Net.id ? G.player.name : ((Net.players.get(id) || {}).name || 'Player'));
    return (this.myPad === pad ? [G.player.name] : []).concat(pad.members.map(m => m.name));
  },
  /** your line on the pad's screen (-1: you're not on it) */
  onIt(pad) { return Net.online ? this.netIds(pad).indexOf(Net.id) : this.myPad === pad ? 0 : -1; },
  /** the server's pads changed: a station starting (or stopped) */
  onNetPads() {
    for (const st of QUEUE_STATIONS) {
      const q = Net.pads && Net.pads[st.id], was = st.startT;
      st.startT = q && q.s > 0 ? q.s : 0;
      if (st.startT > 0 && !(was > 0) && this.myPad && this.myPad.st === st) Sfx.play('count', 0.7);
    }
  },
  refreshScreen(pad) {
    const key = this.names(pad).join(',') + '|' + Math.ceil(pad.st.startT);
    if (key === pad.key) return;
    pad.key = key;
    redrawBoard(pad.screen, (g, W, H) => this.drawScreen(pad, g, W, H));
  },

  drawStats(g, w, h) {
    const s = Settings.data.stats;
    g.fillStyle = '#151a24'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd24a'; g.fillRect(0, 0, w, 96);
    g.fillStyle = '#151a24'; g.font = 'bold 60px Fredoka, Inter, sans-serif'; g.textAlign = 'center';
    g.fillText(Account.user ? Account.user.name.toUpperCase() : 'YOUR STATS', w / 2, 70);
    const rows = [['Matches', s.matches], ['Wins', s.wins], ['Eliminations', s.kills], ['K/D', (s.kills / Math.max(1, s.deaths)).toFixed(2)]];
    g.textAlign = 'left';
    rows.forEach((r, i) => {
      const y = 190 + i * 100;
      g.fillStyle = '#9aa4b5'; g.font = '600 46px Inter, sans-serif'; g.fillText(r[0], 60, y);
      g.fillStyle = '#ffffff'; g.font = 'bold 56px Fredoka, Inter, sans-serif'; g.textAlign = 'right'; g.fillText(String(r[1]), w - 60, y); g.textAlign = 'left';
    });
  },
  refreshStats() { if (this.statsBoard) redrawBoard(this.statsBoard); },

  /** went online while here: the wandering NPCs and the made-up names on the pads go (real
      people take their place) */
  dropNpcs() {
    for (const pad of this.pads) for (const m of pad.members.slice()) this.removeMember(pad, m);
    for (const n of this.npcs) { Bots.release(n.name); n.destroy(); }
    this.npcs = [];
  },

  exit() {
    for (const n of this.npcs) { Bots.release(n.name); n.destroy(); }
    this.npcs = [];
    for (const pad of this.pads) pad.members.length = 0;
    this.myPad = null;
    UI.prompt(null);
  },

  // ------------------------------------------------------------ queue
  /** someone (a wandering NPC if one is free, otherwise just a name) joins this pad */
  addMember(pad) {
    const free = this.npcs.find(n => !n.ai.queued && !n.emote);
    if (free) {
      free.ai.queued = pad;
      const spots = pad.def.size;
      const i = pad.members.length + (this.myPad === pad ? 1 : 0);
      const ang = (i / Math.max(1, spots)) * Math.PI * 2;
      free.ai.spot = { x: pad.def.x + Math.cos(ang) * pad.def.half * 0.45, z: pad.def.z + Math.sin(ang) * pad.def.half * 0.45 };
      pad.members.push({ name: free.name, npc: free });
    } else {
      pad.members.push({ name: Bots.name(), npc: null });
    }
  },
  removeMember(pad, m) {
    const i = pad.members.indexOf(m);
    if (i >= 0) pad.members.splice(i, 1);
    if (m.npc) { m.npc.ai.queued = null; m.npc.ai.wp = null; } else Bots.release(m.name);
  },

  updateQueue(dt, p) {
    // which pad is the player standing on?
    let on = null;
    for (const pad of this.pads) {
      const d = pad.def;
      if (p.alive && Math.abs(p.pos.x - d.x) < d.half && Math.abs(p.pos.z - d.z) < d.half && p.pos.y < 1) { on = pad; break; }
    }
    if (Net.online) {
      // online: the server keeps the pads and starts the match, with the real players on them only
      if (on !== this.myPad) {
        this.myPad = on; this.padRetry = 1;
        Net.send({ t: 'pad', st: on ? on.st.id : null, i: on ? on.def.team : 0 });
        if (on) Sfx.play('pad', 0.8);
      } else if (on && this.onIt(on) < 0 && this.count(on) < on.def.size && (this.padRetry = (this.padRetry || 0) - dt) <= 0) {
        this.padRetry = 1;                                   // that side was full and has a spot now
        Net.send({ t: 'pad', st: on.st.id, i: on.def.team });
      }
      for (const st of QUEUE_STATIONS) {
        if (!(st.startT > 0)) continue;
        const before = Math.ceil(st.startT);
        st.startT = Math.max(0.01, st.startT - dt);        // holds at 1 until the server starts it
        if (Math.ceil(st.startT) !== before && this.myPad && this.myPad.st === st) Sfx.play('count', 0.7);
      }
      for (const pad of this.pads) this.refreshScreen(pad);
      return;
    }
    if (on !== this.myPad) {
      if (on && this.count(on) >= on.def.size) {
        // pad already full: one of the others steps off to make room
        this.removeMember(on, on.members[on.members.length - 1]);
      }
      if (this.myPad) this.myPad.st.startT = 0;
      this.myPad = on;
      if (on) { Sfx.play('pad', 0.8); on.st.fillT = rand(1.0, 2.0); }
    }
    for (const st of QUEUE_STATIONS) {
      const pads = this.pads.filter(x => x.st === st);
      const mine = this.myPad && this.myPad.st === st;
      const full = pads.every(x => this.count(x) >= x.def.size);
      if (mine) {
        // others keep joining until every pad of this station is full
        st.fillT -= dt;
        if (!full && st.fillT <= 0) {
          const open = pads.filter(x => this.count(x) < x.def.size);
          open.sort((a, b) => (this.count(a) / a.def.size) - (this.count(b) / b.def.size));
          this.addMember(open[0]);
          st.fillT = rand(0.7, 1.8);
        }
        if (full) {
          if (st.startT <= 0) { st.startT = 3.0; Sfx.play('count', 0.7); }
          else {
            const before = Math.ceil(st.startT);
            st.startT -= dt;
            if (Math.ceil(st.startT) !== before && st.startT > 0) Sfx.play('count', 0.7);
            if (st.startT <= 0) { this.launch(st); return; }
          }
        } else st.startT = 0;
      } else {
        st.startT = 0;
        // background life: people drift on and off other pads (never filling the last spot);
        // online, the pads show only who is really there
        this.bgT -= dt;
        if (this.bgT <= 0 && !Net.online) {
          this.bgT = rand(1.5, 4);
          const pad = pick(pads);
          if (Math.random() < 0.55 && this.count(pad) < pad.def.size - 1) this.addMember(pad);
          else if (pad.members.length) this.removeMember(pad, pick(pad.members));
        }
      }
    }
    for (const pad of this.pads) this.refreshScreen(pad);
  },

  /** every pad full: hand the roster to the match */
  launch(st) {
    const pads = this.pads.filter(x => x.st === st);
    const myTeam = this.myPad.def.team;
    const roster = pads.map(x => x.members.map(m => m.name));
    for (const pad of pads) {
      for (const m of pad.members) {
        if (!m.npc) continue;
        const i = this.npcs.indexOf(m.npc);
        if (i >= 0) this.npcs.splice(i, 1);
        m.npc.destroy();
      }
    }
    for (const pad of pads) pad.members.length = 0;
    st.startT = 0;
    Sfx.play('go', 0.7);
    Match.queue(st, myTeam, roster);
  },

  // ------------------------------------------------------------ frame
  update(dt) {
    const p = G.player;
    PlayerCtl.update(dt);
    p.update(dt, !!G.uiOpen);
    for (const n of this.npcs) {
      if (n.ai.queued) {
        const s = n.ai.spot;
        const mv = _b3.set(s.x - n.pos.x, 0, s.z - n.pos.z);
        const d = mv.length();
        if (d > 0.35) { mv.divideScalar(d); n.wish.copy(mv); n.bodyYaw = lerpAngle(n.bodyYaw, Math.atan2(-mv.x, -mv.z), Math.min(1, dt * 8)); }
        else { n.wish.set(0, 0, 0); n.bodyYaw = lerpAngle(n.bodyYaw, Math.PI, Math.min(1, dt * 5)); }
        if (n.grounded && d > 0.6 && World.raycast(_b1.set(n.pos.x, n.pos.y + 0.6, n.pos.z), mv, 1.2) < 1.0) n.jump(true);
        n.update(dt, false);
      } else Bots.updateNPC(n, dt);
    }
    if (!p.alive && p.deadT > 2) p.spawn(MAPS.lobby.spawn);
    if (G.state !== 'lobby') return;
    if (!G.uiOpen) this.updateQueue(dt, p);
    if (G.state !== 'lobby') return;
    // shooting range portal
    const rp = RANGE_PORTAL;
    if (!G.uiOpen && p.pos.x > rp.x - 0.8 && Math.abs(p.pos.z - rp.z) < 2.9 && p.pos.y < 3) { Range.enter(); return; }
    // avatar booth
    const k = LOBBY_KIOSK;
    const near = Math.hypot(p.pos.x - (k.x + 1), p.pos.z - k.z) < 4.5;
    if (this.myPad && Net.online && this.onIt(this.myPad) < 0) UI.prompt(this.count(this.myPad) >= this.myPad.def.size ? 'This side is full' : 'Joining…');
    else if (this.myPad) {
      const st = this.myPad.st;
      UI.prompt(st.startT > 0 ? `<b>${st.label}</b> starting in ${Math.ceil(st.startT)}…` : `Queued for <b>${st.label}</b> — waiting for players (${this.pads.filter(x => x.st === st).reduce((s, x) => s + this.count(x), 0)}/${st.teams.reduce((a, b) => a + b, 0)})`);
    } else if (near) UI.prompt('<b>E</b> Edit avatar');
    else UI.prompt(null);
    if (!G.uiOpen && !Chat.isTyping() && near && Input.pressed('KeyE')) UI.openAvatar();
    for (const a of G.agents) a.animate(dt, a !== p || PlayerCtl.showBody());
    PlayerCtl.placeCamera(dt);
    p.rig.root.visible = p.alive && PlayerCtl.showBody();
  }
};
