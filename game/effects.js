/* =====================================================================
   effects.js — pooled tracers, particles, rings, explosions, gibs,
   thrown grenades and the grenade aim arc. Nothing allocates per frame.
   ===================================================================== */
'use strict';

/* Grenades fly on a fixed 1/120 s step so the aim arc (same function,
   same numbers) lands exactly where the real grenade will. */
const NADE_DT = 1 / 120;
const NADE_G = GRAVITY * 0.85;
const _nd = new THREE.Vector3(), _ax = new THREE.Vector3();
function nadeStep(s) {
  s.vel.y += NADE_G * NADE_DT;
  const sp = s.vel.length();
  const step = sp * NADE_DT;
  if (step > 1e-6) {
    _nd.copy(s.vel).divideScalar(sp);
    const hit = World.raycast(s.pos, _nd, step + 0.12);
    if (hit < step + 0.12) {
      s.pos.addScaledVector(_nd, Math.max(0, hit - 0.12));
      const sx = World.raycast(s.pos, _ax.set(Math.sign(s.vel.x) || 1, 0, 0), 0.3) < 0.3;
      const sy = World.raycast(s.pos, _ax.set(0, Math.sign(s.vel.y) || -1, 0), 0.3) < 0.3 || s.pos.y < 0.15;
      const sz = World.raycast(s.pos, _ax.set(0, 0, Math.sign(s.vel.z) || 1), 0.3) < 0.3;
      if (sx) s.vel.x *= -0.45;
      if (sz) s.vel.z *= -0.45;
      if (sy || (!sx && !sz)) { s.vel.y *= -0.38; s.vel.x *= 0.72; s.vel.z *= 0.72; }
      if (s.vel.lengthSq() < 0.25) s.vel.set(0, 0, 0);
      return true;
    }
    s.pos.addScaledVector(s.vel, NADE_DT);
  }
  if (s.pos.y < 0.12) {
    s.pos.y = 0.12;
    s.vel.y = Math.abs(s.vel.y) * 0.35; s.vel.x *= 0.8; s.vel.z *= 0.8;
    if (s.vel.lengthSq() < 0.25) s.vel.set(0, 0, 0);
  }
  return false;
}

function makeDotTexture(ring) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (ring) {
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 3.5;
    g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(32, 32, 27, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 3, 0, Math.PI * 2); g.fill();
  } else {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

/** the scope glint's star: a warm halo (so it still shows against the white maps, where pure
    white would vanish), four long rays and four short ones, and a white-hot core */
function makeGlintTexture() {
  const S = 128, m = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(m, m, 0, m, m, m * 0.62);
  gr.addColorStop(0, 'rgba(255,210,110,0.75)'); gr.addColorStop(0.45, 'rgba(255,170,60,0.32)'); gr.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const ray = (ang, len, w) => {
    g.save(); g.translate(m, m); g.rotate(ang);
    const lg = g.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,236,170,0.95)'); lg.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(0, -w); g.lineTo(len, 0); g.lineTo(0, w); g.closePath(); g.fill();
    g.restore();
  };
  for (let i = 0; i < 4; i++) ray(i * Math.PI / 2, m * 0.98, 3.6);
  for (let i = 0; i < 4; i++) ray(Math.PI / 4 + i * Math.PI / 2, m * 0.5, 2.4);
  const core = g.createRadialGradient(m, m, 0, m, m, m * 0.16);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}
const _gl1 = new THREE.Vector3(), _gl2 = new THREE.Vector3(), _gl3 = new THREE.Vector3();

const FX = {
  group: null,
  tracers: [], tracerGeo: null,
  rings: [], booms: [], gibs: [], nades: [],
  P: null,
  pred: null,

  init() {
    this.group = new THREE.Group();
    World.scene.add(this.group);
    // bullet streak: a unit box from z=0 to z=+1; Object3D.lookAt points +Z at the target,
    // so the streak always runs from its tail toward where the bullet is going
    this.tracerGeo = new THREE.BoxGeometry(1, 1, 1);
    this.tracerGeo.translate(0, 0, 0.5);
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, depthWrite: false, toneMapped: false }));
      m.visible = false; m.frustumCulled = false;
      this.group.add(m);
      this.tracers.push({ mesh: m, life: 0, a: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, d: 0, trail: 2.5, w: 0.035 });
    }
    const rg = new THREE.RingGeometry(0.34, 0.6, 28);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      m.visible = false;
      this.group.add(m);
      this.rings.push({ mesh: m, life: 0, max: 1 });
    }
    const sg = new THREE.SphereGeometry(1, 16, 10);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, depthWrite: false, toneMapped: false }));
      m.visible = false;
      this.group.add(m);
      this.booms.push({ mesh: m, life: 0, max: 1, r: 1 });
    }
    const N = 420;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setDrawRange(0, 0);
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    pts.frustumCulled = false;
    this.group.add(pts);
    this.P = { N, pos, col, geo, list: [] };
    // grenade aim arc: dotted path + a ring where it goes off
    const PN = 160;
    const pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3));
    pgeo.setDrawRange(0, 0);
    const dots = new THREE.Points(pgeo, new THREE.PointsMaterial({ size: 0.13, map: makeDotTexture(false), transparent: true, depthWrite: false,
      toneMapped: false, alphaTest: 0.05, sizeAttenuation: true }));
    dots.frustumCulled = false; dots.renderOrder = 5; dots.visible = false;
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeDotTexture(true), depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
    ring.scale.setScalar(1.4); ring.renderOrder = 6; ring.visible = false;
    this.group.add(dots, ring);
    this.pred = { N: PN, geo: pgeo, dots, ring, s: { pos: new THREE.Vector3(), vel: new THREE.Vector3() }, t: 0 };
  },

  /** a bright streak (length `trail`) that flies from the muzzle a to the hit point b */
  tracer(a, b, color, width, trail) {
    const t = this.tracers.find(x => x.life <= 0) || this.tracers[0];
    const len = a.distanceTo(b);
    if (len < 0.3) return;
    t.a.copy(a);
    t.dir.copy(b).sub(a).divideScalar(len);
    t.len = len; t.d = 0;
    t.trail = trail || 2.5; t.w = width || 0.035;
    t.mesh.material.color.set(color || 0xfff1a8);
    t.mesh.material.opacity = 0.95;
    t.mesh.visible = false;
    t.life = 1;
  },
  updateTracer(t, dt) {
    t.d += 330 * dt;                         // bullet speed (units/s)
    const head = Math.min(t.d, t.len);
    const tail = Math.max(0, Math.min(t.d - t.trail, t.len));
    if (tail >= t.len - 0.01) { t.life = 0; t.mesh.visible = false; return; }
    const m = t.mesh;
    m.position.copy(t.a).addScaledVector(t.dir, tail);
    _nd.copy(t.a).addScaledVector(t.dir, head);
    m.lookAt(_nd);
    m.scale.set(t.w, t.w, Math.max(0.01, head - tail));
    m.material.opacity = 0.95 * (t.d < t.len ? 1 : clamp(1 - (t.d - t.len) / t.trail, 0, 1));
    m.visible = true;
  },

  particles(p, color, n, speed, life, gravity, spread) {
    const P = this.P, c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (P.list.length >= P.N) P.list.shift();
      const s = speed * (0.4 + Math.random() * 0.6);
      const th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1));
      P.list.push({
        x: p.x, y: p.y, z: p.z,
        vx: Math.sin(ph) * Math.cos(th) * s, vy: Math.abs(Math.cos(ph)) * s * (spread || 1) + speed * 0.2, vz: Math.sin(ph) * Math.sin(th) * s,
        r: c.r, g: c.g, b: c.b, life: life * (0.6 + Math.random() * 0.4), max: life, grav: gravity
      });
    }
  },
  sparks(p, color, n) { this.particles(p, color || 0xffe066, n || 6, 7, 0.28, GRAVITY * 0.6); },
  dust(p) { this.particles(p, 0xe9eef5, 2, 1.6, 0.35, 0, 0.5); },

  ring(p, color, life, scale) {
    const r = this.rings.find(x => x.life <= 0) || this.rings[0];
    r.mesh.position.set(p.x, p.y + 0.08, p.z);
    r.mesh.material.color.set(color || 0xffffff);
    r.mesh.visible = true;
    r.life = r.max = life || 0.36;
    r.scale = scale || 3.8;
  },

  explosion(p, radius, flash) {
    const b = this.booms.find(x => x.life <= 0) || this.booms[0];
    b.mesh.position.copy(p);
    b.mesh.material.color.set(flash ? 0xffffff : 0xffa640);
    b.mesh.visible = true;
    b.life = b.max = flash ? 0.25 : 0.45;
    b.r = radius;
    if (!flash) {
      this.particles(p, 0xff8a2a, 40, 12, 0.6, GRAVITY * 0.3);
      this.particles(p, 0x555555, 26, 5, 1.1, 2);
    } else {
      this.particles(p, 0xffffff, 26, 9, 0.4, 0);
    }
  },

  /** break an R15 rig into flying parts (blocky knockout). As in their video (2026-12-08) the
      parts then glow red, lose their weight and float up, fading away (one shared red material
      per body, so they fade together) */
  gib(agent, impulse, impulseK) {
    const rig = agent.rig;
    rig.root.updateMatrixWorld(true);
    const def = Assets.rigDefs.r15;
    const red = { mat: new THREE.MeshBasicMaterial({ color: 0xff3048, transparent: true, opacity: 0.9, depthWrite: false }), n: 0 };
    for (const part of Assets.r15Parts) {
      const t = Assets.templates[part.mesh];
      const j = rig.joints[part.joint];
      const g = new THREE.Mesh(t.geometry, Assets.material(part.role, (rig.colors && rig.colors[part.role]) || '#cccccc'));
      g.position.copy(t.position).sub(def.worldPivot[part.joint]).applyMatrix4(j.matrixWorld);
      j.getWorldQuaternion(g.quaternion);
      const v = new THREE.Vector3(rand(-4, 4), rand(3, 8), rand(-4, 4));
      if (impulse) v.addScaledVector(impulse, (impulseK || 0.6) * rand(0.7, 1.2));
      this.addGib(g, v, 1.7, red);
    }
  },
  addGib(mesh, v, life, red) {
    if (this.gibs.length > 90) this.dropGib(this.gibs.shift());
    mesh.castShadow = true;
    this.group.add(mesh);
    if (red) red.n++;
    this.gibs.push({ mesh, v, w: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life, max: life, red });
  },
  dropGib(g) {
    this.group.remove(g.mesh);
    if (g.red && --g.red.n <= 0) g.red.mat.dispose();
  },

  /** spawn a thrown grenade (id = weapon id) with `fuse` seconds left */
  throwNade(owner, id, from, vel, fuse) {
    const def = WEAPON_DEFS[id];
    const parts = Assets.weaponParts(def.model);
    const g = new THREE.Group();
    if (parts) g.add(parts.body);
    g.position.copy(from);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.group.add(g);
    // the spoon flies off as it leaves the hand
    if (parts && parts.spoon) {
      parts.spoon.position.copy(from);
      this.addGib(parts.spoon, new THREE.Vector3(vel.x * 0.25 + rand(-2, 2), 4 + rand(0, 2), vel.z * 0.25 + rand(-2, 2)), 1.6);
    }
    this.nades.push({ owner, id, def, mesh: g, s: { pos: from.clone(), vel: vel.clone() }, pos: null, acc: 0, fuse,
      spin: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) });
  },

  /** aim arc: simulate exactly like the real grenade, draw dots and a ring at the blast spot */
  predict(pos, vel, fuse) {
    const P = this.pred;
    const s = P.s;
    s.pos.copy(pos); s.vel.copy(vel);
    const arr = P.geo.attributes.position.array;
    const cam = World.camera.position;
    let n = 0, t = 0;
    const steps = Math.min(Math.ceil(fuse / NADE_DT), 720);
    for (let i = 0; i < steps; i++) {
      nadeStep(s);
      t += NADE_DT;
      if (i % 3 === 2 && n < P.N && s.vel.lengthSq() > 0.01) {
        const dx = s.pos.x - cam.x, dy = s.pos.y - cam.y, dz = s.pos.z - cam.z;
        if (dx * dx + dy * dy + dz * dz > 0.8) { arr[n * 3] = s.pos.x; arr[n * 3 + 1] = s.pos.y; arr[n * 3 + 2] = s.pos.z; n++; }
      }
    }
    P.geo.setDrawRange(0, n);
    P.geo.attributes.position.needsUpdate = true;
    P.dots.visible = true;
    P.ring.visible = true;
    P.ring.position.copy(s.pos);
    P.ring.position.y += 0.1;
  },
  hidePredict() { if (this.pred) { this.pred.dots.visible = false; this.pred.ring.visible = false; } },

  // ---------------------------------------------------------------- scope glint
  /* Their request (2026-12-08, "like roblox rivals", where the Sniper "gives off sniper glare when
     scoping"; the look here is ours): anyone else scoped in with a scoped gun shows a bright
     star on the front lens of the scope. It is strongest with the scope pointed at you and fades
     to nothing side-on (none from behind). It stays about the same size on screen at any range,
     so a far-off sniper gives themselves away; walls still hide it. You never see your own. */
  glints: new Map(), glintTex: null, glintLens: {},
  updateGlints() {
    const cam = World.camera, now = new Set();
    for (const a of G.agents) {
      if (a.isPlayer || !a.alive || a.netHidden || a.unarmed || !a.weapon || !a.weapon.scope || !(a.ads > 0.5) || !a.rig.root.visible) continue;
      const body = a.weaponAtt && a.weaponAtt.parts.body, m = a.weapon.model;
      if (!(m in this.glintLens)) { const p = Assets.points(m); this.glintLens[m] = p.fsight || p.muzzle || null; }
      const lens = this.glintLens[m];
      if (!body || !lens) continue;
      const at = _gl1.copy(lens).applyMatrix4(body.matrixWorld);
      const to = _gl2.copy(cam.position).sub(at), dist = Math.max(0.01, to.length());
      to.divideScalar(dist);
      const face = lookDir(a.bodyYaw, a.pitch, _gl3).dot(to);          // 1 = the scope looks right at you
      if (face <= 0.02) continue;
      const x = Math.min(1, face / 0.95), I = Math.pow(x * x * (3 - 2 * x), 1.5);
      let sp = this.glints.get(a);
      if (!sp) {
        if (!this.glintTex) this.glintTex = makeGlintTexture();
        sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glintTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
        this.group.add(sp); this.glints.set(a, sp);
      }
      const size = clamp(dist * 0.085, 0.8, 9) * (0.55 + 0.45 * I) * (1 + 0.15 * Math.sin(G.t * 11 + a.id * 1.7));
      sp.scale.set(size, size, 1);
      sp.material.opacity = Math.min(1, I * 1.15);
      sp.material.rotation = G.t * 0.6 + a.id;
      sp.position.copy(at).addScaledVector(to, Math.min(0.4, dist * 0.5));   // just in front of the gun
      sp.visible = true;
      now.add(a);
    }
    for (const [a, sp] of this.glints) {
      if (now.has(a)) continue;
      sp.visible = false;
      if (!G.agents.includes(a)) { this.group.remove(sp); sp.material.dispose(); this.glints.delete(a); }
    }
  },

  update(dt) {
    this.updateGlints();
    for (const t of this.tracers) if (t.life > 0) this.updateTracer(t, dt);
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(1 + k * r.scale);
      r.mesh.material.opacity = (1 - k) * 0.9;
    }
    for (const b of this.booms) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) { b.mesh.visible = false; continue; }
      const k = 1 - b.life / b.max;
      b.mesh.scale.setScalar(b.r * (0.25 + k * 0.85));
      b.mesh.material.opacity = (1 - k) * 0.85;
    }
    const P = this.P;
    let n = 0;
    for (let i = P.list.length - 1; i >= 0; i--) {
      const p = P.list[i];
      p.life -= dt;
      if (p.life <= 0) { P.list.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    }
    for (const p of P.list) {
      const f = p.life / p.max;
      P.pos[n * 3] = p.x; P.pos[n * 3 + 1] = p.y; P.pos[n * 3 + 2] = p.z;
      P.col[n * 3] = p.r * f + (1 - f) * 0.2; P.col[n * 3 + 1] = p.g * f + (1 - f) * 0.2; P.col[n * 3 + 2] = p.b * f + (1 - f) * 0.2;
      n++;
    }
    P.geo.setDrawRange(0, n);
    P.geo.attributes.position.needsUpdate = true;
    P.geo.attributes.color.needsUpdate = true;
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const g = this.gibs[i];
      g.life -= dt;
      const age = g.max - g.life;
      if (g.red && age > 0.12) {
        // red: weightless, slowing down and drifting up, the whole body fading out together
        if (g.mesh.material !== g.red.mat) { g.mesh.material = g.red.mat; g.mesh.castShadow = false; }
        const k = Math.exp(-3.2 * dt);
        g.v.x *= k; g.v.z *= k; g.v.y = g.v.y * k + 2.2 * (1 - k);
        g.w.multiplyScalar(Math.exp(-1.5 * dt));
        g.red.mat.opacity = 0.9 * clamp(g.life / (g.max - 0.12), 0, 1);      // (its parts share a life: same value)
      } else g.v.y += GRAVITY * 0.8 * dt;
      g.mesh.position.addScaledVector(g.v, dt);
      g.mesh.rotation.x += g.w.x * dt; g.mesh.rotation.y += g.w.y * dt; g.mesh.rotation.z += g.w.z * dt;
      if (g.mesh.position.y < 0.15) { g.mesh.position.y = 0.15; g.v.y = Math.abs(g.v.y) * 0.3; g.v.x *= 0.7; g.v.z *= 0.7; g.w.multiplyScalar(0.7); }
      if (!g.red && g.life < 0.4) g.mesh.scale.setScalar(Math.max(0.01, g.life / 0.4));
      if (g.life <= 0) { this.dropGib(g); this.gibs.splice(i, 1); }
    }
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const g = this.nades[i];
      g.acc += dt;
      let boom = false;
      while (g.acc >= NADE_DT) {
        g.acc -= NADE_DT;
        g.fuse -= NADE_DT;
        if (nadeStep(g.s) && g.s.vel.lengthSq() > 4) Sfx.play('bounce', 0.6, g.s.pos);
        if (g.fuse <= 0) { boom = true; break; }
      }
      g.mesh.position.copy(g.s.pos);
      const sp = Math.min(1, g.s.vel.length() / 8);
      g.mesh.rotation.x += g.spin.x * dt * sp; g.mesh.rotation.z += g.spin.z * dt * sp;
      if (boom) {
        this.group.remove(g.mesh);
        this.nades.splice(i, 1);
        g.pos = g.s.pos;
        Combat.detonate(g);
      }
    }
  },

  clearAll() {
    for (const g of this.gibs) this.dropGib(g);
    this.gibs.length = 0;
    for (const g of this.nades) this.group.remove(g.mesh);
    this.nades.length = 0;
    this.P.list.length = 0;
    for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; }
    this.hidePredict();
  }
};

/* ---------- damage numbers (DOM, pooled), timed from their 2026-12-07 Rivals clip (30 fps):
   a hit puts ONE number on top of the target's head, popping in. Hits that land while it
   still sits there add to it (a shotgun blast or an automatic burst reads as one number),
   pop it again and keep it there; it takes the colour of the latest hit (white body, red
   head). HOLD s after the last hit it is tossed to a random side: up a little, then down,
   turning that way faster and faster, shrinking, fading at the end; gone FLY s later. A hit
   while it's still dropping adds to it too (their ask, 2026-12-09: it keeps stacking until
   the drop is over): it's back on the head with the new total, popping, and drops again
   HOLD s after that. Once it's gone, a hit starts a new one at 0. Sizes and speeds are for
   a 1080p screen. ---------- */
const DmgNumbers = {
  pool: [], live: [],
  HOLD: 0.12, FLY: 0.5, POP: 0.15,
  GRAV: 2000,           // px/s² pulling it down once tossed
  SPIN: 860,            // deg/s²: its angle is SPIN·t² (≈ 95° at 0.33 s, as in the clip)
  init() {
    const layer = $('damage-layer');
    this._p = new THREE.Vector3();
    for (let k = 0; k < 12; k++) {
      const el = document.createElement('div'); el.className = 'dmg'; el.innerHTML = '<span></span>';
      layer.appendChild(el);
      this.pool.push({ el, txt: el.firstChild, who: null, total: 0, hold: 0, pop: 0, fly: false, ft: 0, side: 1, vx: 0, vy: 0, pos: new THREE.Vector3() });
    }
  },
  anchor(n, a) { n.pos.set(a.pos.x, a.pos.y + (a.height || 2), a.pos.z); },    // top of the head
  show(victim, worldPos, amount, head) {
    if (!Settings.data.damageNumbers) return;
    let n = this.live.find(o => o.who === victim);               // (still dropping too: it's caught and added to)
    if (!n) {
      n = this.pool.find(o => !o.who) || this.live.shift();      // all in use: take the oldest
      n.who = victim; n.total = 0;
      this.live.push(n);
    }
    n.fly = false; n.ft = 0;                                     // (back on the head)
    this.anchor(n, victim);
    n.total += amount; n.hold = 0; n.pop = 0;
    n.txt.textContent = Math.round(n.total);
    n.el.className = 'dmg' + (head ? ' head' : '');
  },
  hide(n, i) { n.el.style.opacity = 0; n.who = null; this.live.splice(i, 1); },
  update(dt) {
    const S = UI.scale || 1;                                       // the UI's scale (--ui), as their font
    for (let i = this.live.length - 1; i >= 0; i--) {
      const n = this.live[i];
      if (!Settings.data.damageNumbers) { this.hide(n, i); continue; }
      n.pop += dt;
      if (!n.fly) {
        if (n.who.alive) this.anchor(n, n.who);                   // sits on their head (stays where they fell)
        if ((n.hold += dt) >= this.HOLD) {                         // tossed from where it is now
          n.fly = true; n.ft = 0;
          n.side = Math.random() < 0.5 ? -1 : 1;
          n.vx = n.side * rand(170, 230); n.vy = -rand(180, 330);
        }
      } else if ((n.ft += dt) >= this.FLY) { this.hide(n, i); continue; }
      const p = this._p.copy(n.pos).project(World.camera);
      if (p.z > 1) { n.el.style.opacity = 0; continue; }
      let x = (p.x * 0.5 + 0.5) * innerWidth, y = (-p.y * 0.5 + 0.5) * innerHeight - 22 * S;
      const q = 1 - Math.min(1, n.pop / this.POP);
      let rot = 0, sc = 1 + 0.3 * q * q, op = 1;                  // the pop: 1.3x back to 1
      if (n.fly) {
        const t = n.ft, k = t / this.FLY, f = clamp((t - 0.3) / (this.FLY - 0.3), 0, 1);
        x += n.vx * t * S;
        y += (n.vy * t + 0.5 * this.GRAV * t * t) * S;
        rot = n.side * this.SPIN * t * t;
        sc *= 1 - 0.35 * k * k;
        op = 1 - f * f * (3 - 2 * f);
      }
      n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      n.el.style.opacity = op.toFixed(2);
    }
  }
};
