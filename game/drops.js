/* =====================================================================
   drops.js — FFA's Heal and Ammo packs (their ask, 2026-12-14; their
   pictures of Rivals' for how they look and move, the models our own):
   whoever goes down in FFA drops one of each where they fell. They float
   over the floor, bobbing and turning, glowing, light rays and sparkles
   round them. Walk into one to take it: the Heal pack gives back
   DROP_HEAL of your health (only with health to fill), the Ammo pack
   fills every gun you carry (each copy too) and cuts a reload short
   (only with something to fill). Anyone can take them; they go after
   DROP_LIFE s, blinking at the end. Online the server says who got one
   first (server.js 'take' / 'mtake'); with bots it's this game.
   ===================================================================== */
'use strict';

const DROP_R = 1.35;              // how near (studs, across) you take one
const DROP_UP = 1.05;             // how high it floats over the floor
const _dv = new THREE.Vector3(), _dd = new THREE.Vector3(0, -1, 0);

const dLin = c => new THREE.Color(c).convertSRGBToLinear();          // (colours as written: the output is sRGB)
const Drops = {
  list: [],          // { id, k: 'heal' | 'ammo', at: floor point, t: age, life, g: its group, body, glow, rays, sparks, gone: 0..1 (taken: popping away), asked }
  n: 1,              // ids offline (online: the server's)
  tex: null,

  // ------------------------------------------------------------ the looks (made once, cloned)
  /** a soft round glow, light rays and a four-pointed sparkle, white (tinted by each sprite) */
  textures() {
    if (this.tex) return this.tex;
    const make = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; };
    const glow = make(g => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,.55)'); r.addColorStop(0.55, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    });
    const rays = make(g => {
      g.translate(64, 64);
      for (let i = 0; i < 14; i++) {
        g.rotate(Math.PI * 2 / 14 + (i % 2 ? 0.09 : -0.05));
        const L = i % 2 ? 46 : 62, w = i % 2 ? 2.2 : 3.4;
        const lg = g.createLinearGradient(0, 0, 0, -L);
        lg.addColorStop(0, 'rgba(255,255,255,.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = lg;
        g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, -L); g.lineTo(w, 0); g.closePath(); g.fill();
      }
    });
    const spark = make(g => {
      g.translate(64, 64);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 20);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(-20, -20, 40, 40);
      g.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, -60); g.lineTo(5, 0); g.closePath(); g.fill(); }
    });
    return (this.tex = { glow, rays, spark });
  },
  /** a plus with rounded corners, thick and soft-edged, jelly green that glows */
  healModel() {
    if (this._heal) return this._heal;
    const a = 0.15, b = 0.43;           // half the arm's width, half the plus's span
    const P = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]].map(([x, y]) => new THREE.Vector2(x, y));
    const s = new THREE.Shape(), r = 0.075, n = P.length;
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n];
      const u = p0.clone().sub(p1).normalize().multiplyScalar(r).add(p1), v = p2.clone().sub(p1).normalize().multiplyScalar(r).add(p1);
      if (i === 0) s.moveTo(u.x, u.y); else s.lineTo(u.x, u.y);
      s.quadraticCurveTo(p1.x, p1.y, v.x, v.y);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 4, curveSegments: 5 });
    geo.center();
    const mat = new THREE.MeshStandardMaterial({ color: dLin('#22d94f'), emissive: dLin('#0b7a25'), emissiveIntensity: 0.6, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.96 });
    const m = new THREE.Mesh(geo, mat);
    // (a lighter core inside it, so it reads as a lit jelly rather than flat paint)
    const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: dLin('#8dffa6'), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.setScalar(0.72);
    m.add(core);
    return (this._heal = m);
  },
  /** two rounds side by side, gold cases with pointed tips, leaning a little */
  ammoModel() {
    if (this._ammo) return this._ammo;
    const g = new THREE.Group();
    const caseMat = new THREE.MeshStandardMaterial({ color: dLin('#f5b520'), emissive: dLin('#6a3c00'), emissiveIntensity: 0.45, metalness: 0.45, roughness: 0.28 });
    const tipMat = new THREE.MeshStandardMaterial({ color: dLin('#e8891a'), emissive: dLin('#5e2a00'), emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.25 });
    const R = 0.105, H = 0.36;
    const caseGeo = new THREE.CylinderGeometry(R, R, H, 22);
    const rimGeo = new THREE.CylinderGeometry(R * 1.12, R * 1.12, 0.045, 22);
    // the tip: an ogive turned round its axis
    const prof = [];
    for (let i = 0; i <= 10; i++) { const k = i / 10; prof.push(new THREE.Vector2(R * 0.96 * Math.sqrt(1 - k * k * 0.96) * (1 - k * 0.08), k * 0.27)); }
    prof.push(new THREE.Vector2(0, 0.285));
    const tipGeo = new THREE.LatheGeometry(prof, 22);
    for (const x of [-0.125, 0.125]) {
      const b = new THREE.Group();
      const c = new THREE.Mesh(caseGeo, caseMat); c.position.y = 0;
      const rim = new THREE.Mesh(rimGeo, caseMat); rim.position.y = -H / 2 + 0.02;
      const tip = new THREE.Mesh(tipGeo, tipMat); tip.position.y = H / 2;
      b.add(c, rim, tip);
      b.position.set(x, -0.08, 0);
      g.add(b);
    }
    g.rotation.z = -0.32;
    return (this._ammo = g);
  },

  // ------------------------------------------------------------ in and out
  /** a drop: kind 'heal' | 'ammo', over the floor under (x, y, z), for life s; id: the server's (online) */
  add(k, x, y, z, life, id) {
    if (k !== 'heal' && k !== 'ammo') return null;
    if (id && this.list.some(d => d.id === id)) return null;
    const T = this.textures(), heal = k === 'heal', tint = dLin(heal ? '#5dff7a' : '#ffcf4a');
    // set on the floor under where they fell (one who went down in the air drops it on the ground)
    const top = World.raycast(_dv.set(x, y + 1.2, z), _dd, 40);
    const fy = top < 40 ? y + 1.2 - top : y;
    const g = new THREE.Group();
    g.position.set(x, fy + DROP_UP, z);
    const body = (heal ? this.healModel() : this.ammoModel()).clone();
    g.add(body);
    const sprite = (tex, s, op) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: tint, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.setScalar(s);
      g.add(sp);
      return sp;
    };
    const glow = sprite(T.glow, 1.6, 0.5), rays = sprite(T.rays, 2.3, 0.32);
    const sparks = [];
    for (let i = 0; i < 6; i++) {
      const sp = sprite(T.spark, 0.22, 0);
      sp.material.color.set(0xffffff);
      sparks.push({ sp, a: Math.random() * Math.PI * 2, r: rand(0.35, 0.7), y: rand(-0.4, 0.5), ph: Math.random(), sp0: rand(0.5, 0.9) });
    }
    World.scene.add(g);
    const d = { id: id || this.n++, k, at: new THREE.Vector3(x, fy, z), t: 0, life: life || DROP_LIFE, g, body, glow, rays, sparks, gone: 0, asked: 0, spin: Math.random() * 6.28 };
    this.list.push(d);
    return d;
  },
  /** someone went down (FFA): a Heal pack and an Ammo pack side by side where they fell (with bots: here; online the
      server's, in its 'mkill': addNet) */
  spawnPair(a) {
    if (!a || !a.pos) return;
    this.add('heal', a.pos.x - 0.7, a.pos.y, a.pos.z, DROP_LIFE);
    this.add('ammo', a.pos.x + 0.7, a.pos.y, a.pos.z, DROP_LIFE);
  },
  /** the server's drops ([id, kind, x, y, z, ms left]) */
  addNet(list) {
    if (!Array.isArray(list)) return;
    for (const e of list) if (Array.isArray(e) && e.length >= 6) this.add(String(e[1]), +e[2] || 0, +e[3] || 0, +e[4] || 0, Math.max(0.5, (+e[5] || 0) / 1000), e[0] | 0);
  },
  remove(d) {
    World.scene.remove(d.g);
    const i = this.list.indexOf(d);
    if (i >= 0) this.list.splice(i, 1);
  },
  clear() { for (const d of this.list.slice()) this.remove(d); },

  // ------------------------------------------------------------ taking one
  /** a can use it: health to fill (Heal), or a gun not full (Ammo) */
  wants(a, k) {
    if (!a || !a.alive) return false;
    if (k === 'heal') return a.hp < a.maxHp - 0.01;
    if (a.rl) return true;
    for (const id of a.loadout) {
      const def = WEAPON_DEFS[id];
      if (def && def.mag && ((a.ammo[id] | 0) < def.mag || (a.reserve[id] | 0) < (def.reserve || 0))) return true;
    }
    if (a.dups) for (const s in a.dups) { const c = a.dups[s], def = WEAPON_DEFS[c.id]; if (def && def.mag && (c.a < def.mag || c.r < (def.reserve || 0))) return true; }
    return false;
  },
  /** what it does to whoever took it (hp: the server's health after a Heal pack, online) */
  give(a, k, hp) {
    if (k === 'heal') {
      const before = a.hp;
      a.hp = hp !== undefined ? clamp(+hp || 0, 0, a.maxHp) : Math.min(a.maxHp, a.hp + a.maxHp * DROP_HEAL);
      if (a.isPlayer) { UI.healFx(Math.round(a.hp - before)); Sfx.play('heal', 0.8); }
      return;
    }
    // every gun full, each copy too (an admin's spawned ones: their own stock, character.js dups); a reload stops
    for (const id of a.loadout) { const def = WEAPON_DEFS[id]; if (def && def.mag) { a.ammo[id] = def.mag; a.reserve[id] = def.reserve || 0; } }
    if (a.dups) for (const s in a.dups) { const c = a.dups[s], def = WEAPON_DEFS[c.id]; if (def && def.mag) { c.a = def.mag; c.r = def.reserve || 0; } }
    if (a.rl) { a.endReload(); if (VM.of(a)) VM.stopAct(); Sfx.stop('wpn' + a.id); }
    if (a.isPlayer) { UI.onAmmo(); UI.renderHotbar(); UI.ammoFx(); Sfx.play('ammo', 0.8); }
  },
  /** online: who took it (the server's word) */
  netTake(m) {
    const d = this.list.find(x => x.id === (m.d | 0));
    if (d && !d.gone) d.gone = 0.001;
    const a = Net.agentOf(+m.id) || (Spec.on ? (G.agents.find(x => x.netId === +m.id) || null) : null);
    if (!a || !d) return;
    if (a.isPlayer || d.k === 'heal') this.give(a, d.k, m.hp);
  },

  // ------------------------------------------------------------ every frame (Match.update, Spec.update)
  update(dt) {
    if (!this.list.length) return;
    const online = G.state === 'match' && !!Match.net, fight = G.state === 'match' && Match.phase === 'fight';
    const now = performance.now();
    for (const d of this.list.slice()) {
      d.t += dt;
      // taken: it pops up and away
      if (d.gone) {
        d.gone += dt / 0.28;
        const k = Math.min(1, d.gone);
        d.g.scale.setScalar(1 + k * 0.6);
        d.g.position.y = d.at.y + DROP_UP + k * 0.5;
        for (const o of [d.glow, d.rays]) o.material.opacity = (1 - k) * 0.7;
        d.body.visible = k < 0.5;
        if (k >= 1) this.remove(d);
        continue;
      }
      if (d.t >= d.life) { this.remove(d); continue; }
      // float, facing whoever looks at it (a flat plus seen edge on doesn't read: their pictures show them from the front)
      // and swaying; the glow breathes behind it, the rays turn; sparkles come and go round it
      const cp = World.camera.position, gp = d.g.position, cx = cp.x - gp.x, cz = cp.z - gp.z, cl = Math.hypot(cx, cz) || 1;
      gp.y = d.at.y + DROP_UP + Math.sin(d.t * 2.4 + d.spin) * 0.1;
      d.body.rotation.y = Math.atan2(cx, cz) + Math.sin(d.t * 1.3 + d.spin) * 0.42;
      d.glow.position.set(-cx / cl * 0.3, 0, -cz / cl * 0.3); d.rays.position.copy(d.glow.position);
      d.glow.material.opacity = 0.42 + Math.sin(d.t * 3.1) * 0.1;
      d.rays.material.rotation = d.t * 0.35;
      d.rays.material.opacity = 0.28 + Math.sin(d.t * 2.2 + 1) * 0.08;
      for (const s of d.sparks) {
        const ph = (d.t * s.sp0 + s.ph) % 1;
        const tw = Math.sin(ph * Math.PI);
        s.sp.material.opacity = tw * 0.95;
        s.sp.scale.setScalar(0.08 + tw * 0.2);
        s.sp.position.set(Math.cos(s.a + d.t * 0.4) * s.r, s.y + ph * 0.35, Math.sin(s.a + d.t * 0.4) * s.r);
      }
      // the last 3 s it blinks, faster as it goes
      const left = d.life - d.t;
      d.g.visible = left > 3 || Math.sin(d.t * (left > 1.5 ? 14 : 24)) > -0.2;
      if (!fight) continue;
      // whoever walks into it (online: you, and the server says if you were first)
      for (const a of G.agents) {
        if (!a.alive || a.netHidden || (online && a !== G.player)) continue;
        if (Math.abs(a.pos.x - d.at.x) > DROP_R || Math.abs(a.pos.z - d.at.z) > DROP_R) continue;
        if ((a.pos.x - d.at.x) ** 2 + (a.pos.z - d.at.z) ** 2 > DROP_R * DROP_R || a.pos.y < d.at.y - 1.2 || a.pos.y > d.at.y + 2.6) continue;
        if (!this.wants(a, d.k)) continue;
        if (online) { if (now - d.asked > 600) { d.asked = now; Net.send({ t: 'take', d: d.id }); } break; }
        this.give(a, d.k);
        d.gone = 0.001;
        break;
      }
    }
  }
};
