/* =====================================================================
   lobby.js — the walk-around lobby (third person, no weapons): the
   queue bays (one pad per team + a screen with the count), the
   shooting-range door, the avatar booth, stats board, wandering players.
   The building itself is buildLobby in maps.js.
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
  // it casts a shadow onto the wall behind it (a plate has one side: both go into the shadow map)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, shadowSide: THREE.DoubleSide }));
  m.castShadow = true;
  m.userData = { canvas: c, tex, draw };
  return m;
}
function redrawBoard(m, draw) {
  const u = m.userData;
  (draw || u.draw)(u.canvas.getContext('2d'), u.canvas.width, u.canvas.height);
  u.tex.needsUpdate = true;
}

const Lobby = {
  npcs: [], decor: [], pads: [], statsBoard: null, myPad: null, bgT: 2,

  /** online, the lobby's own fights (server.js lobbyHit: an admin's weapons there): the body of player id here */
  netAgent(id) {
    if (id === Net.id) return G.player;
    const p = Net.players.get(id), a = p && p.agent;
    return a && a.ctx === 'lobby' && G.agents.includes(a) ? a : null;
  },
  /** someone hurt in the lobby: their health as the server keeps it (yours: the hurt look and sound) */
  netDamage(m) {
    if (G.state !== 'lobby') return;
    const v = this.netAgent(+m.v), by = this.netAgent(+m.a);
    if (!v) return;
    if (m.m > 0) v.maxHp = +m.m;                      // (a script's Humanoid.MaxHealth)
    const was = v.hp, hp = Math.max(0, +m.hp || 0);
    v.hp = hp;
    if (v === G.player && was > hp) { UI.hurt(was - hp, by === v ? null : by); Sfx.play('hurt', 0.5); }
  },
  /** someone killed in the lobby: they go limp (the ragdoll) and get up again in a moment (theirs: update) */
  netKill(m) {
    if (G.state !== 'lobby') return;
    const v = this.netAgent(+m.v), by = this.netAgent(+m.a);
    if (!v || v.lgone || (v === G.player && !v.alive)) return;
    v.lgone = v !== G.player;
    v.alive = true; v.hp = 0;
    Combat.kill(v, by && by !== v ? by : null, isWeaponId(m.w) ? m.w : null, !!m.h, null, m.g || null);
  },
  enter() {
    if (this.npcs && this.npcs.length) this.exit();     // (entered twice: the old NPCs and their name tags go)
    G.state = 'lobby';
    Combat.ffa = false;
    this.decorBuilt = false;
    World.load(MAPS.lobby);
    FX.clearAll();
    const p = G.player;
    p.team = 'lobby';
    p.colors = Avatar.of(Settings.data);
    Assets.colorRig(p.rig, p.colors);
    VM.setColors(p.colors);
    p.loadout = Settings.data.loadout.slice(); p.baseN = 4;
    p.setUnarmed(true);
    p.spawn(MAPS.lobby.spawn);
    // (an admin's spawned weapons come back with them: just those, out, in first person. admin.js)
    if (p.extra && p.extra.length && Account.isAdmin()) { p.loadout = p.extra.slice(); p.baseN = 0; p.refill(); p.slot = 0; p.setUnarmed(false); }
    if (Net.online && Account.isAdmin()) Net.send({ t: 'load', l: p.unarmed ? [] : p.loadout.slice() });     // (the others there see them in your hands)
    G.agents = [p];
    G.cam.mode = 'tp';
    G.cam.yaw = 0; G.cam.pitch = -0.2;
    G.cam.dist = G.cam.targetDist = G.cam.colDist = 6.25;
    Input.unlock();
    this.buildDecor();
    this.npcs = [];
    for (let i = 0; i < (Net.online ? 0 : 8); i++) {     // online, the people here are real
      const n = Bots.make('lobby', 'npc', { shirt: pick(NPC_SHIRTS), unarmed: true });
      n.invulnerable = true;
      n.spawn({ x: rand(-17, 17), y: 0, z: rand(-12, 17), yaw: rand(0, 6.28) });
      this.npcs.push(n);
      G.agents.push(n);
    }
    this.myPad = null;
    Rigs.spawn(MAPS.lobby);               // (the lobby's Rigs, from the Map Studio: rigs.js)
    Inst.setScreen(MAPS.lobby.ui);         // (its ScreenGuis: instances.js)
    if (Net.online) this.onNetPads();     // a station may be counting down already
    UI.enterLobby();
  },

  /** a flat sign: text on a dark plate with a coloured edge (on a wall, facing `rotY`) */
  sign(text, w, h, col, sub) {
    return makeBoard(w, h, (g, W, H) => {
      g.fillStyle = '#151a24'; g.fillRect(0, 0, W, H);
      g.fillStyle = col; g.fillRect(0, H - 12, W, 12); g.fillRect(0, 0, W, 6);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `bold ${Math.round(H * (sub ? 0.42 : 0.56))}px Fredoka, Inter, sans-serif`;
      g.fillText(text, W / 2, H * (sub ? 0.4 : 0.52));
      if (sub) { g.fillStyle = col; g.font = `700 ${Math.round(H * 0.17)}px Inter, sans-serif`; g.fillText(sub, W / 2, H * 0.76); }
    }, 100);
  },

  buildDecor() {
    this.decor = [];
    this.pads = [];
    this.decorBuilt = true;
    const add = (o, x, y, z, rotY) => { o.position.set(x, y, z); o.rotation.y = rotY || 0; World.mapGroup.add(o); this.decor.push(o); return o; };
    for (const st of QUEUE_STATIONS) st.startT = 0;
    // the map's own QueuePads (their ask, 2026-12-21: "add QueuePad in the map studio and the queue screen which creator can
    // link the queue pad to the screen and adjust the gamemode"; instances.js): each its GameMode's queue, its Team's side,
    // its QueueScreen showing who's on it. A lobby that has none (one made before them): the pads and screens drawn here
    const qp = typeof Inst !== 'undefined' ? Inst.qpads : [];
    if (qp.length) {
      const sp = MAPS.lobby.spawn || { x: 0, z: 0 };
      for (const P of qp) {
        const st = stationOf(P.mode);
        if (!st || st.ffa || P.team < 0 || P.team >= st.teams.length) continue;
        const scr = P.link ? Inst.qscreens.find(s => s.qi === P.link) || null : null;
        // (which way people on it face: away from its screen, else toward where you come in)
        const fx = scr ? P.c.x - scr.c.x : sp.x - P.c.x, fz = scr ? P.c.z - scr.c.z : sp.z - P.c.z;
        const def = { x: P.c.x, z: P.c.z, half: Math.min(P.b[3], P.b[5]) / 2, color: PAD_COLORS[P.team], team: P.team, size: st.teams[P.team], qp: P, yaw: Math.atan2(-fx, -fz) };
        this.pads.push({ st, def, members: [], screen: null, scr, key: '' });
      }
    } else for (const st of QUEUE_STATIONS) {
      // the station's sign over the bay, on the hall wall; a screen over each pad on the bay's back wall
      const s = st.side, face = -s * Math.PI / 2, col = st.ffa ? FFA_COLOR : '#ffd24a';
      add(this.sign(st.label, 5.6, 1.9, col, st.ffa ? 'FREE FOR ALL' : st.teams.reduce((a, b) => a + b, 0) + ' PLAYERS' + (st.teams.length > 2 ? ' · 3 TEAMS' : '')), s * 6.95, 8.75, st.z, face);
      st.startT = 0;
      for (const pd of st.pads) {
        const w = st.ffa ? 5.4 : 4.4, h = 4.4;
        const pad = { st, def: pd, members: [], screen: null, key: '' };
        pad.screen = add(makeBoard(w, h, (g, W, H) => this.drawScreen(pad, g, W, H), 100), s * 17.94, 4.0, pd.z, face);
        this.pads.push(pad);
      }
    }
    // (the title over the dais and the signs over the ways out are the map's own since 2026-12-18 (maps.js buildLobby:
    // parts with a SurfaceGui, a BillboardGui), to edit in the Map Studio. What's drawn here changes as the game goes:
    // the bays' signs (the modes), the queue screens, the stats; and the credits, which must stay)
    // stats (west) and credits (east): on the walls between the pillars, in front of the light strip
    const board = add(makeBoard(6.2, 4.3, (g, w, h) => this.drawStats(g, w, h), 135.5), -23.75, 4.4, 17.15, Math.PI / 2);
    this.statsBoard = board;
    add(makeBoard(5.6, 2.6, (g, w, h) => {
      g.fillStyle = '#1b2030'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd24a'; g.font = 'bold 30px Inter, sans-serif'; g.fillText('Weapon models (sketchfab.com)', 20, 46);
      g.fillStyle = '#e7ebf2'; g.font = '18px Inter, sans-serif';
      g.fillText('"Low Poly AK-47" by Astrien — CC BY-NC 4.0', 20, 92);
      g.fillText('"Low Poly G17" by PureSaltt — CC BY 4.0', 20, 126);
      g.fillText('"Low-Poly Weapon Asset Pack" by r2detta — CC BY 4.0', 20, 160);
      g.fillText('(Sniper, Uzi, Shotgun, Revolver)', 20, 186);
      g.fillText('"Low-Poly M67" by TastyTony — CC BY 4.0', 20, 220);
    }), 23.75, 2.6, 17.15, -Math.PI / 2);
  },

  drawScreen(pad, g, W, H) { this.paintScreen(g, W, H, this.screenInfo(pad), null); },
  /** what a pad's screen shows: its count, its side, who's on it, the 3-2-1 */
  screenInfo(pad) {
    const st = pad.st, pd = pad.def;
    return { label: st.label, team: pd.team, size: pd.size, n: this.count(pad), people: this.people(pad), mine: this.onIt(pad), startT: st.startT, color: pd.color, ffa: !!st.ffa };
  },
  /** a queue screen's picture, W x H pixels (as the lobby's screens have always been, at any size: k their 440 px's), in its
      QueueScreen's look (bg, tc: text, ac: its edge and side's colour, '' the pad's; grid). info.none: no pad linked to it */
  paintScreen(g, W, H, info, look) {
    look = look || {};
    const k = Math.min(W, H) / 440, col = look.ac || info.color || '#3d8bff', tc = look.tc || '#ffffff', px = n => Math.max(1, Math.round(n * k));
    g.fillStyle = look.bg || '#0c1526'; g.fillRect(0, 0, W, H);
    if (look.grid !== false) {
      g.strokeStyle = 'rgba(120,170,255,0.08)'; g.lineWidth = 2 * k;
      const step = 22 * k;
      for (let x = 0; x < W; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }
    g.lineWidth = 8 * k; g.strokeStyle = col;
    g.strokeRect(6 * k, 6 * k, W - 12 * k, H - 12 * k);
    if (info.none) {
      g.fillStyle = tc; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${px(28)}px Inter, sans-serif`; g.fillText('No QueuePad linked', W / 2, H / 2 - 18 * k, W - 30 * k);
      g.globalAlpha = 0.6; g.font = `600 ${px(18)}px Inter, sans-serif`; g.fillText('a QueuePad\'s Screen: this one', W / 2, H / 2 + 18 * k, W - 30 * k); g.globalAlpha = 1;
      return;
    }
    g.fillStyle = tc; g.font = `bold ${px(64)}px Fredoka, Inter, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(`${info.n}/${info.size}`, 26 * k, 22 * k);
    g.font = `700 ${px(26)}px Inter, sans-serif`; g.fillStyle = col; g.textAlign = 'right';
    g.fillText(info.ffa ? 'FREE FOR ALL' : 'TEAM ' + 'ABC'[info.team], W - 26 * k, 30 * k);
    if (info.label) { g.globalAlpha = 0.65; g.fillStyle = tc; g.font = `700 ${px(18)}px Inter, sans-serif`; g.fillText(info.label, W - 26 * k, 62 * k); g.globalAlpha = 1; }
    // everyone on it: their picture with their name under it (as the pad screens in their video)
    const ppl = info.people || [], mine = info.mine;
    const cols = Math.min(3, info.size), rows = Math.ceil(info.size / cols), cw = (W - 40 * k) / cols;
    const s = Math.max(8, Math.min(cw - 16 * k, (H - 210 * k) / rows - 34 * k));
    g.textAlign = 'center'; g.font = `700 ${px(24)}px Inter, sans-serif`;
    ppl.forEach((p, i) => {
      const x = 20 * k + (i % cols) * cw + (cw - s) / 2, y = 100 * k + Math.floor(i / cols) * (s + 38 * k);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, y, s, s);
      const img = this.headImg(p.colors);
      if (img) g.drawImage(img, x, y, s, s);
      g.fillStyle = mine === i ? '#ffd24a' : '#e7eefb';
      g.fillText(p.name, x + s / 2, y + s + 4 * k, cw - 6 * k);
    });
    g.textAlign = 'left';
    if (info.startT > 0) {
      g.fillStyle = 'rgba(12,21,38,0.85)'; g.fillRect(16 * k, H - 96 * k, W - 32 * k, 76 * k);
      g.fillStyle = '#7dffae'; g.font = `bold ${px(44)}px Fredoka, Inter, sans-serif`; g.textAlign = 'center';
      g.fillText('STARTING ' + Math.ceil(info.startT), W / 2, H - 84 * k);
    } else if (info.n < info.size) {
      g.globalAlpha = 0.35; g.fillStyle = tc; g.font = `600 ${px(24)}px Inter, sans-serif`; g.textAlign = 'center';
      g.fillText('stand on the pad to join', W / 2, H - 52 * k, W - 30 * k); g.globalAlpha = 1;
    }
  },
  /** the lobby's map changed under you (a lobby published while you're in it: instances.js build): its pads again */
  mapChanged() {
    if (!this.decorBuilt) return;
    for (const o of this.decor) if (o.parent) o.parent.remove(o);
    for (const pad of this.pads) for (const m of pad.members.slice()) this.removeMember(pad, m);
    if (this.myPad && Net.online) Net.send({ t: 'pad', st: null, i: 0 });
    this.myPad = null;
    this.buildDecor();
    if (Net.online) this.onNetPads();
  },
  /** which way people standing on a pad face */
  padYaw(pad) { return pad.def.yaw !== undefined ? pad.def.yaw : pad.st.side * Math.PI / 2; },
  // online the pads are the server's (Net.pads: player ids per pad); offline you plus made-up players
  netIds(pad) { const q = Net.pads && Net.pads[pad.st.id]; return (q && Array.isArray(q.p) && q.p[pad.def.team]) || []; },
  /** the pads of pad's mode and side (a map can have more than one QueuePad for a side: they're one queue, as online) */
  mates(pad) { return this.pads.filter(x => x.st === pad.st && x.def.team === pad.def.team); },
  count(pad) { return Net.online ? this.netIds(pad).length : this.mates(pad).reduce((n, x) => n + x.members.length + (this.myPad === x ? 1 : 0), 0); },
  /** the avatar booth: the website's Avatar Editor, in a tab of its own (a look saved there is on here at once: net.js 'look') */
  avatarSite() {
    if (Menus.onPad()) return;
    if (!Account.user || !Account.server) { Chat.system('Log in to change your avatar: the Avatar Editor is on the website.'); return; }
    Input.unlock();
    const w = window.open('/my/avatar', '_blank');
    Chat.system(w ? 'The Avatar Editor opened in a new tab: what you change there is on you here at once.' : 'Your browser stopped the new tab: the Avatar Editor is at ' + location.origin + '/my/avatar');
  },
  /** who is on a pad: [{name, colors, bd: their level and win streak (null: a made-up name)}] */
  people(pad) {
    const me = { name: G.player.name, colors: G.player.colors, bd: Progress.badgeOf(G.player) };
    if (Net.online) return this.netIds(pad).map(id => { if (id === Net.id) return me; const p = Net.players.get(id) || {}; return { name: p.name || 'Player', colors: p.colors, bd: { lv: p.lv || 1, sk: p.sk || 0 } }; });
    const ms = this.mates(pad), out = ms.includes(this.myPad) ? [me] : [];
    for (const x of ms) out.push(...x.members.map(m => ({ name: m.name, colors: m.npc ? m.npc.colors : m.look, bd: m.npc ? Progress.badgeOf(m.npc) : null })));
    return out;
  },
  names(pad) { return this.people(pad).map(p => p.name); },
  /** a head picture (UI.headshot) as an Image the pad screens can draw; null until it has loaded
      (then they draw again) */
  headImg(colors) {
    const url = UI.headshot({ colors: colors || {} });
    this.imgs = this.imgs || {};
    let im = this.imgs[url];
    if (!im) { im = this.imgs[url] = new Image(); im.onload = () => { for (const p of this.pads) p.key = ''; }; im.src = url; }
    return im.complete && im.naturalWidth ? im : null;
  },
  /** the bar at the bottom while you're on a pad (their video): your side's pictures, VS, theirs;
      a place nobody has taken yet is "…"; the 3-2-1 over it once it's starting */
  vsInfo() {
    const pad = this.myPad;
    if (!pad || (Net.online && this.onIt(pad) < 0)) return null;
    // (one pad for each side: yours first)
    const st = pad.st, order = [pad].concat(st.teams.map((_, t) => this.pads.find(x => x.st === st && x.def.team === t)).filter(x => x && x.def.team !== pad.def.team));
    const sides = order.map(x => { const ppl = this.people(x); return Array.from({ length: x.def.size }, (_, i) => ppl[i] || null); });
    // unfair teams (online): one side full, the other short. mine: you're on the short side (your
    // READY counts); n of: how many on it said READY
    let unfair = null;
    if (Net.online && st.unfair >= 0) {
      const short = this.pads.find(x => x.st === st && x.def.team === st.unfair), ids = short ? this.netIds(short) : [];
      unfair = { mine: pad.def.team === st.unfair, ready: st.ready.includes(Net.id), n: ids.filter(id => st.ready.includes(id)).length, of: ids.length };
    }
    return { sides, ffa: !!st.ffa, count: st.startT > 0 ? Math.ceil(st.startT) : 0, unfair };
  },
  /** the READY button (unfair teams): you're ready to start short-handed, or not any more */
  toggleReady() {
    const pad = this.myPad, st = pad && pad.st;
    if (!st || !Net.online || !(st.unfair >= 0) || pad.def.team !== st.unfair || this.onIt(pad) < 0) return;
    Net.send({ t: 'pready', on: st.ready.includes(Net.id) ? 0 : 1 });
    Sfx.play('click', 0.7);
  },
  /** your line on the pad's screen (-1: you're not on it) */
  onIt(pad) { return Net.online ? this.netIds(pad).indexOf(Net.id) : this.mates(pad).includes(this.myPad) ? 0 : -1; },
  /** the server's pads changed: a station starting (or stopped) */
  onNetPads() {
    for (const st of QUEUE_STATIONS) {
      const q = Net.pads && Net.pads[st.id], was = st.startT;
      st.startT = q && q.s > 0 ? q.s : 0;
      st.unfair = q && Number.isInteger(q.u) ? q.u : -1;          // (unfair teams: the short side's pad, who's READY)
      st.ready = q && Array.isArray(q.r) ? q.r : [];
      if (st.startT > 0 && !(was > 0) && this.myPad && this.myPad.st === st) Sfx.play('count', 0.7);
    }
  },
  refreshScreen(pad) {
    const key = this.names(pad).join(',') + '|' + Math.ceil(pad.st.startT);
    if (key === pad.key) return;
    pad.key = key;
    if (pad.scr) Inst.drawQueue(pad.scr, this.screenInfo(pad));          // (a QueueScreen: the map's)
    else if (pad.screen) redrawBoard(pad.screen, (g, W, H) => this.drawScreen(pad, g, W, H));
  },

  drawStats(g, w, h) {
    const s = Settings.data.stats;
    g.fillStyle = '#151a24'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd24a'; g.fillRect(0, 0, w, 96);
    g.fillStyle = '#151a24'; g.font = 'bold 60px Fredoka, Inter, sans-serif'; g.textAlign = 'center';
    g.fillText(Account.user ? Account.shownName().toUpperCase() : 'YOUR STATS', w / 2, 70);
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
    Rigs.clear();
    Inst.setScreen(null);
    for (const n of this.npcs) { Bots.release(n.name); n.destroy(); }
    this.npcs = [];
    for (const pad of this.pads) pad.members.length = 0;
    this.myPad = null;
    UI.prompt(null);
    UI.vsBar(null);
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
      // the way there: through the doorway into the queue hall, then in front of the bay
      const door = MAPS.lobby.door;
      free.ai.path = [];
      if (free.pos.z > door.z - 0.5) free.ai.path.push({ x: rand(-3, 3), z: door.z - 1.5 });
      if (pad.def.qp) { const y = pad.def.yaw, r = pad.def.half + 2.2; free.ai.path.push({ x: pad.def.x - Math.sin(y) * r, z: pad.def.z - Math.cos(y) * r }); }      // (a QueuePad: in front of it)
      else free.ai.path.push({ x: pad.st.side * 2.5, z: pad.st.z });
      pad.members.push({ name: free.name, npc: free });
    } else {
      pad.members.push({ name: Bots.name(), npc: null, look: { skin: pick(SKINS), shirt: pick(NPC_SHIRTS), pants: pick(PANTS) } });
    }
  },
  removeMember(pad, m) {
    const i = pad.members.indexOf(m);
    if (i >= 0) pad.members.splice(i, 1);
    if (m.npc) { m.npc.ai.queued = null; m.npc.ai.wp = null; } else Bots.release(m.name);
  },

  updateQueue(dt, p) {
    if (Net.kicked) return;              // (the account is another game's now: no match starts behind its message)
    // which pad is the player standing on?
    let on = null;
    for (const pad of this.pads) {
      const d = pad.def;
      if (!p.alive) break;
      if (d.qp ? Inst.onQueuePad(d.qp, p.pos) : Math.abs(p.pos.x - d.x) < d.half && Math.abs(p.pos.z - d.z) < d.half && p.pos.y < 1) { on = pad; break; }
    }
    // (the FFA server's lobby: its pads are off, its own matches are what's played here (ffa.js); PLAY takes you out for another)
    if (FFA.on) {
      if (on && !this.ffaPadSaid) Chat.system('The pads are off in the Free For All server: Leave FFA (top middle) to queue on one, or use PLAY.');
      this.ffaPadSaid = !!on;
      if (this.myPad) { this.myPad = null; if (Net.online) Net.send({ t: 'pad', st: null, i: 0 }); }
      return;
    }
    if (Net.online) {
      // online: the server keeps the pads and starts the match, with the real players on them only
      if (on !== this.myPad) {
        this.myPad = on; this.padRetry = 1;
        Net.send({ t: 'pad', st: on ? on.st.id : null, i: on ? on.def.team : 0 });
        if (on) { Sfx.play('pad', 0.8); Menus.clearUi(true); }       // (the lobby's menus close on a pad)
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
        const x = this.mates(on).find(y => y.members.length);
        if (x) this.removeMember(x, x.members[x.members.length - 1]);
      }
      if (this.myPad) this.myPad.st.startT = 0;
      this.myPad = on;
      // as in their video: the 3-2-1 starts as soon as you're on; the places still open ("…")
      // are filled by matchmaking when it ends (made-up players: bots in the match)
      if (on) { Sfx.play('pad', 0.8); on.st.startT = 3.0; Sfx.play('count', 0.7); Menus.clearUi(true); }
    }
    for (const st of QUEUE_STATIONS) {
      const pads = this.pads.filter(x => x.st === st);
      if (this.myPad && this.myPad.st === st) {
        const before = Math.ceil(st.startT);
        st.startT -= dt;
        if (st.startT <= 0) { this.launch(st); return; }
        if (Math.ceil(st.startT) !== before) Sfx.play('count', 0.7);
      } else {
        st.startT = 0;
        // background life: people drift on and off other pads (never filling the last spot);
        // online, the pads show only who is really there
        this.bgT -= dt;
        if (this.bgT <= 0 && !Net.online) {
          this.bgT = rand(1.5, 4);
          const pad = pads.length ? pick(pads) : null;          // (a lobby with no pad for this mode: none)
          if (!pad) continue;
          if (Math.random() < 0.55 && this.count(pad) < pad.def.size - 1) this.addMember(pad);
          else if (pad.members.length) this.removeMember(pad, pick(pad.members));
        }
      }
    }
    for (const pad of this.pads) this.refreshScreen(pad);
  },

  /** the countdown ran out: the people on the pads, and made-up players for the places still
      open (matchmaking), go to the match */
  launch(st) {
    const pads = this.pads.filter(x => x.st === st);
    const myTeam = this.myPad.def.team;
    // (each side's: everyone on its pads (a map's QueuePads: any number for a side, or none), bots for the places still open)
    const roster = st.teams.map((size, t) => {
      const ms = pads.filter(x => x.def.team === t), list = [];
      for (const x of ms) for (const m of x.members) { const c = m.npc ? m.npc.colors : m.look; list.push({ name: m.name, skin: c.skin, shirt: c.shirt, pants: c.pants }); }
      while (list.length + (ms.includes(this.myPad) ? 1 : 0) < size) list.push(botEntry());
      return list;
    });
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
    this.myPad = null;          // (back in the lobby still on the pad, e.g. a vote that fell through: a fresh 3-2-1)
    Sfx.play('go', 0.7);
    Match.queue(st, myTeam, roster);
  },

  /** PLAY offline (menus.js): nobody else to find, so every other place is a bot */
  launchBots(st) {
    // (your side: your party's people first, party.js)
    const roster = st.teams.map((size, ti) => { const list = ti === 0 ? Party.offlineSide(size - 1) : []; while (list.length + (ti === 0 ? 1 : 0) < size) list.push(botEntry()); return list; });
    if (this.myPad) { this.myPad.st.startT = 0; this.myPad = null; }
    Sfx.play('go', 0.7);
    Match.queue(st, 0, roster);
  },

  // ------------------------------------------------------------ frame
  update(dt) {
    const p = G.player;
    PlayerCtl.update(dt);
    p.update(dt, !!G.uiOpen);
    for (const n of this.npcs) {
      if (n.ai.queued) {
        const path = n.ai.path || [];
        if (path.length && Math.hypot(path[0].x - n.pos.x, path[0].z - n.pos.z) < 1.3) path.shift();
        const s = path.length ? path[0] : n.ai.spot;
        const mv = _b3.set(s.x - n.pos.x, 0, s.z - n.pos.z);
        const d = mv.length();
        if (d > 0.35 || path.length) { mv.divideScalar(Math.max(d, 0.01)); n.wish.copy(mv); n.bodyYaw = lerpAngle(n.bodyYaw, Math.atan2(-mv.x, -mv.z), Math.min(1, dt * 8)); }
        else { n.wish.set(0, 0, 0); n.bodyYaw = lerpAngle(n.bodyYaw, this.padYaw(n.ai.queued), Math.min(1, dt * 5)); }   // facing the hall (away from its screen)
        if (n.grounded && d > 0.6 && World.raycast(_b1.set(n.pos.x, n.pos.y + 0.6, n.pos.z), mv, 1.2) < 1.0) n.jump(true);
        n.update(dt, false);
      } else Bots.updateNPC(n, dt);
    }
    Rigs.update(dt);
    if (!p.alive && p.deadT > 2) { p.spawn(MAPS.lobby.spawn); if (Net.online) Net.send({ t: 'lup' }); }     // (online: server.js, full health again)
    if (G.state !== 'lobby') return;
    if (!G.uiOpen) this.updateQueue(dt, p);
    if (G.state !== 'lobby') return;
    // the map's ProximityPrompts (instances.js): the avatar booth's (E: the website's Avatar Editor), the range door's
    // (walked into: the Shooting Range), and any an admin has put in the lobby in the Map Studio (buildLobby's are parts
    // like any other since 2026-12-18, to edit there)
    const ip = this.myPad ? null : Inst.tick(dt, p);
    if (G.state !== 'lobby') return;          // (one took you somewhere: the range)
    if (this.myPad && Net.online && this.onIt(this.myPad) < 0) UI.prompt(this.count(this.myPad) >= this.myPad.def.size ? 'This side is full' : 'Joining…');
    else UI.prompt(this.myPad ? null : ip);          // (on a pad: the VS bar at the bottom says it all)
    UI.vsBar(G.uiOpen ? null : this.vsInfo());
    for (const a of G.agents) a.animate(dt, a !== p || PlayerCtl.showBody());
    PlayerCtl.placeCamera(dt);
    p.rig.root.visible = p.alive && PlayerCtl.showBody();
  }
};
