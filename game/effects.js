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

/* finishers (charms.js FIN_LOOKS; their ask, 2026-12-08, our own designs): how a body goes. mode:
   what its parts do (float: the usual, drifting up and fading; fall: dropping; rise: all together,
   slowly up; hold: frozen still, then shattering; pull: into one point; melt: sinking into the
   floor); mat: the one material they all turn to; parts: false, no body parts (something else
   instead); extra: what else happens. Sizes go by the body's height (agent.height). The ones from
   bubbles down: Finisher Pack 2 (their ask, 2026-12-10) */
const FIN_PAINTS = [0xff7a3d, 0x4fe6ff, 0xff4fd8, 0x7dff5a, 0xffe066];
/** a flat round mark on the floor (a splat, a puddle, a scorch), growing in, then fading out */
function finSpot(fx, x, y, z, r, color, life, opacity) {
  const m = new THREE.Mesh(fx.discGeo || (fx.discGeo = new THREE.CircleGeometry(1, 28)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.03, z); m.scale.setScalar(0.01);
  fx.prop(m, life, (p, k) => { p.mesh.scale.setScalar(r * Math.min(1, 0.2 + k * 6)); p.mesh.material.opacity = opacity * Math.min(1, (1 - k) / 0.35); if (k > 0.98) p.mesh.material.dispose(); });
  return m;
}
const finMat = (c, o) => () => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, opacity: 0.9, depthWrite: false }, o));
const finLin = c => new THREE.Color(c).convertSRGBToLinear();          // (as written: the output is sRGB)
const finStd = (c, o) => () => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.35, metalness: 0.2 }, o, { color: finLin(c) }, o && o.emissive !== undefined ? { emissive: finLin(o.emissive) } : {}));
const FIN_FX = {
  '': { mode: 'float', mat: finMat(0xff3048) },
  confetti: { mode: 'fall', life: 1.0, extra(a, c) {
    for (const col of [0xff5fa2, 0x4fe6ff, 0xffe066, 0x7dff8a, 0xb45cff, 0xffffff]) this.particles(c, col, 12, 11, 1.7, GRAVITY * 0.15, 1.3);
    Sfx.play('pin', 0.6, c);
  } },
  flowers: { mode: 'float', mat: finMat(0xff8fcf), extra(a, c) { for (const col of [0xff8fcf, 0xffffff, 0xffd23a, 0xff5fa2]) this.particles(c, col, 12, 5, 1.6, -2, 0.8); } },
  coins: { mode: 'fall', mat: finStd(0xffc23d, { metalness: 0.85, roughness: 0.25, emissive: 0x4a3000 }), extra(a, c) {
    this.particles(c, 0xffd23a, 44, 10, 1.2, GRAVITY * 0.6, 1.4); this.ring(a.pos, 0xffc23d, 0.5, 4); Sfx.play('shell', 0.8, c);
  } },
  balloon: { mode: 'rise', life: 2.6, extra(a, c) {
    const h = a.height || 5, grp = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(h * 0.13, 18, 14), new THREE.MeshStandardMaterial({ color: finLin(0xff4f6d), roughness: 0.25 }));
    b.scale.set(1, 1.2, 1); b.position.y = h * 0.62;
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h * 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    str.position.y = h * 0.25;
    grp.add(b, str);
    grp.position.set(a.pos.x, a.pos.y + h * 0.8, a.pos.z);
    this.prop(grp, 2.5, (p, k, dt) => { p.v = Math.min((p.v || 0.5) + 1.6 * dt, 1.5); p.mesh.position.y += p.v * dt; p.mesh.rotation.z = Math.sin(k * 14) * 0.1; });
    this.later(2.45, () => { const at = grp.position.clone(); at.y += h * 0.62; this.particles(at, 0xff4f6d, 26, 6, 0.5, GRAVITY * 0.3); Sfx.play('pin', 0.7, at); });
  } },
  cubes: { parts: false, extra(a, c) {
    const h = a.height || 5, m = new THREE.MeshStandardMaterial({ color: finLin(0x4fe6ff), emissive: finLin(0x0b5e70), roughness: 0.3 });
    const geo = this.cubeGeo || (this.cubeGeo = new THREE.BoxGeometry(1, 1, 1));
    for (let i = 0; i < 28; i++) {
      const g = new THREE.Mesh(geo, m);
      g.scale.setScalar(h * rand(0.05, 0.1));
      g.position.set(a.pos.x + rand(-0.12, 0.12) * h, a.pos.y + rand(0.05, 0.95) * h, a.pos.z + rand(-0.12, 0.12) * h);
      const v = new THREE.Vector3(g.position.x - a.pos.x, 0, g.position.z - a.pos.z).multiplyScalar(4).add(new THREE.Vector3(rand(-2, 2), rand(3, 8), rand(-2, 2)));
      this.addGib(g, v, rand(1.1, 1.6), null);
    }
    this.particles(c, 0x4fe6ff, 30, 7, 0.8, GRAVITY * 0.3); this.ring(a.pos, 0x4fe6ff, 0.45, 4); Sfx.play('pin', 0.5, c);
  } },
  ghost: { mode: 'rise', life: 2.2, op: 0.82, mat: finMat(0x8fb8ff, { opacity: 0.82 }), extra(a, c) { this.particles(c, 0xa9c8ff, 30, 2.5, 1.6, -1, 0.7); this.particles(c, 0xffffff, 14, 2, 1.2, -1, 0.5); } },
  freeze: { mode: 'hold', hold: 0.6, life: 1.9, mat: finStd(0xbfeaff, { roughness: 0.08, metalness: 0.1, emissive: 0x1a4a66 }), extra(a, c) {
    this.particles(c, 0xffffff, 16, 2, 0.6, 0);
    this.later(0.6, () => { this.particles(c, 0xbfeaff, 40, 8, 0.9, GRAVITY * 0.5); this.particles(c, 0xffffff, 20, 6, 0.7, GRAVITY * 0.4); Sfx.play('slashHit', 0.6, c); });
  } },
  bolt: { mode: 'fall', mat: finStd(0x1c1a18, { roughness: 0.9 }), extra(a, c) {
    const h = a.height || 5, grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xfff6b0, transparent: true, toneMapped: false, depthWrite: false });
    const top = new THREE.Vector3(a.pos.x + rand(-2, 2), a.pos.y + 40, a.pos.z + rand(-2, 2));
    let prev = top.clone();
    for (let i = 1; i <= 7; i++) {
      const p = new THREE.Vector3(a.pos.x, a.pos.y + h * 0.5, a.pos.z).lerp(top, 1 - i / 7);
      if (i < 7) { p.x += rand(-1.4, 1.4); p.z += rand(-1.4, 1.4); }
      const seg = new THREE.Mesh(this.tracerGeo, mat);
      seg.position.copy(prev); seg.lookAt(p); seg.scale.set(0.25, 0.25, prev.distanceTo(p));
      grp.add(seg); prev = p;
    }
    this.prop(grp, 0.4, (p, k) => { mat.opacity = k < 0.5 ? 1 : 2 - k * 2; p.mesh.visible = k < 0.12 || k > 0.22; });
    this.explosion(c, 3, true);
    this.particles(c, 0xffe066, 40, 10, 0.7, GRAVITY * 0.4);
    Sfx.play('boom', 0.45, c);
  } },
  void: { mode: 'pull', life: 1.3, mat: finStd(0x3a0a6e, { emissive: 0x2a0050 }), extra(a, c) {
    const h = a.height || 5, s = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x07000d }));
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.7, 40), new THREE.MeshBasicMaterial({ color: 0xb45cff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    s.add(halo); s.position.copy(c);
    this.prop(s, 1.4, (p, k, dt) => {
      p.mesh.scale.setScalar(Math.max(0.01, h * 0.2 * Math.sin(Math.min(1, k * 1.12) * Math.PI)));
      halo.quaternion.copy((this.cam || World.camera).quaternion); halo.rotateZ(k * 9);      // (this.cam: the finisher stage's, armory.js)
    });
    this.particles(c, 0xb45cff, 30, 3, 1.2, 0, 0.5);
    this.later(1.3, () => { this.ring(a.pos, 0xb45cff, 0.5, 5); this.particles(c, 0xd9a6ff, 30, 8, 0.6, 0); });
    Sfx.play('pin', 0.5, c);
  } },
  // ---- Finisher Pack 2
  bubbles: { mode: 'float', op: 0.55, mat: finMat(0x8fe3ff, { opacity: 0.55 }), extra(a, c) {      // into soap bubbles, drifting up and popping
    const h = a.height || 5, geo = this.bubbleGeo || (this.bubbleGeo = new THREE.SphereGeometry(1, 18, 12));
    const m = new THREE.MeshStandardMaterial({ color: finLin(0xd8f6ff), roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 18; i++) {
      const b = new THREE.Mesh(geo, m), r = h * rand(0.025, 0.07), vx = rand(-0.12, 0.12) * h, vz = rand(-0.12, 0.12) * h, ph = rand(0, 6), up = h * rand(0.22, 0.4);
      b.scale.setScalar(r);
      b.position.set(c.x + rand(-0.14, 0.14) * h, a.pos.y + rand(0.1, 0.95) * h, c.z + rand(-0.14, 0.14) * h);
      this.prop(b, rand(0.7, 1.9), (p, k, dt) => {
        p.mesh.position.x += (vx + Math.cos(k * 11 + ph) * 0.1 * h) * dt; p.mesh.position.y += up * dt; p.mesh.position.z += vz * dt;
        p.mesh.scale.setScalar(r * (1 + 0.06 * Math.sin(k * 30 + ph)));
        if (k > 0.96 && !p.popped) { p.popped = true; p.mesh.visible = false; this.particles(p.mesh.position, 0xe8fbff, 7, 0.5 * h, 0.25, 0); }
      });
    }
    this.particles(c, 0xbff0ff, 20, 0.6 * h, 0.6, -2);
    Sfx.play('pin', 0.35, c);
  } },
  paint: { mode: 'fall', mat: () => finStd(pick(FIN_PAINTS), { roughness: 0.22, metalness: 0 })(), extra(a, c, red) {      // a burst of wet paint, splats on the floor
    const h = a.height || 5, col = red.mat.color.clone().convertLinearToSRGB().getHex();
    for (let i = 0; i < 7; i++) { const ang = rand(0, Math.PI * 2), d = i ? rand(0.25, 0.75) * h : 0; finSpot(this, a.pos.x + Math.cos(ang) * d, a.pos.y, a.pos.z + Math.sin(ang) * d, (i ? rand(0.07, 0.16) : 0.3) * h, col, rand(2.2, 2.8), 0.92); }
    this.particles(c, col, 50, 2.6 * h, 0.9, GRAVITY * 0.55); this.particles(c, 0xffffff, 10, 1.2 * h, 0.4, GRAVITY * 0.4);
    Sfx.play('land', 0.6, c);
  } },
  melt: { mode: 'melt', life: 1.5, mat: finStd(0x7dff5a, { roughness: 0.12, metalness: 0, emissive: 0x174f0c }), extra(a, c, red) {      // down into a puddle of goo
    red.floor = a.pos.y;
    finSpot(this, a.pos.x, a.pos.y, a.pos.z, 0.42 * (a.height || 5), 0x4fd13a, 2.4, 0.9);
    this.later(0.15, () => this.particles(c, 0x7dff5a, 26, 0.5 * (a.height || 5), 1.0, GRAVITY * 0.4));
    Sfx.play('land', 0.4, c);
  } },
  fireworks: { parts: false, extra(a, c) {      // off like a box of rockets, bursting overhead
    const h = a.height || 5, geo = this.sparkGeo || (this.sparkGeo = new THREE.SphereGeometry(1, 10, 8));
    this.particles(c, 0xffffff, 26, 1.2 * h, 0.4, 0); this.ring(a.pos, 0xff4fd8, 0.4, 3);
    FIN_PAINTS.forEach((col, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false })), t = 0.5 + i * 0.09 + rand(0, 0.1);
      m.scale.setScalar(h * 0.03); m.position.copy(c);
      const v = new THREE.Vector3(rand(-0.3, 0.3), 1, rand(-0.3, 0.3)).normalize().multiplyScalar(h * rand(2.2, 2.6));     // (bursting just over the head: seen from close by too)
      this.prop(m, t, (p, k, dt) => { p.mesh.position.addScaledVector(v, dt); v.y += GRAVITY * 0.3 * dt; if (Math.random() < 0.7) this.particles(p.mesh.position, 0xffd27a, 1, 0.1 * h, 0.35, -2); });
      this.later(t, () => {
        const at = m.position.clone();
        this.particles(at, col, 44, 1.5 * h, 1.1, GRAVITY * 0.07); this.particles(at, 0xffffff, 12, 1.1 * h, 0.45, 0);
        m.material.dispose(); Sfx.play('pin', 0.3, at);
      });
    });
    Sfx.play('boom', 0.2, c);
  } },
  meteor: { mode: 'hold', hold: 0.5, life: 2.0, extra(a, c) {      // a burning rock out of the sky, right on them
    const h = a.height || 5, grp = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.15, 1), new THREE.MeshStandardMaterial({ color: finLin(0x4a2a1a), emissive: finLin(0xff4a08), emissiveIntensity: 0.75, roughness: 0.9, flatShading: true }));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(h * 0.14, h * 1.6, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    tail.position.y = h * 0.8;           // (its wide end at the rock, its point back along the way it came)
    grp.add(rock, tail);
    const to = new THREE.Vector3(a.pos.x, a.pos.y + h * 0.2, a.pos.z), from = to.clone().add(new THREE.Vector3(rand(-1, 1) * h * 1.3, h * 5, rand(-1, 1) * h * 1.3));
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
    grp.position.copy(from);
    this.prop(grp, 0.5, (p, k, dt) => {
      p.mesh.position.lerpVectors(from, to, k * k); rock.rotation.x += 7 * dt; rock.rotation.z += 5 * dt;
      this.particles(p.mesh.position, 0xffa640, 2, 0.25 * h, 0.35, 2);
      if (k > 0.97) { rock.geometry.dispose(); tail.geometry.dispose(); }
    });
    this.later(0.5, () => {
      this.explosion(to, 0.9 * h); this.ring(a.pos, 0xff8a2a, 0.6, 6);
      finSpot(this, a.pos.x, a.pos.y, a.pos.z, 0.5 * h, 0x160b06, 2.6, 0.8);
      this.particles(c, 0xffd27a, 30, 1.6 * h, 0.8, GRAVITY * 0.5);
      Sfx.play('boom', 0.6, to);
    });
  } }
};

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
  gib(agent, impulse, impulseK, fin, killer) {
    const rig = agent.rig;
    rig.root.updateMatrixWorld(true);
    const def = Assets.rigDefs.r15;
    // a finisher (charms.js: the killer's, for the weapon it was): its own way of going; else the usual red
    const F = FIN_FX[fin] ? fin : '', look = FIN_FX[F];
    const c = new THREE.Vector3(agent.pos.x, agent.pos.y + (agent.height || 5) * 0.5, agent.pos.z);
    const red = { mat: look.mat ? look.mat() : null, n: 0, mode: look.mode || 'fall', hold: look.hold || 0, op: look.op, c };
    if (look.parts !== false) for (const part of Assets.r15Parts) {
      const t = Assets.templates[part.mesh];
      const j = rig.joints[part.joint];
      const g = new THREE.Mesh(t.geometry, Assets.material(part.role, (rig.colors && rig.colors[part.role]) || '#cccccc'));
      g.position.copy(t.position).sub(def.worldPivot[part.joint]).applyMatrix4(j.matrixWorld);
      j.getWorldQuaternion(g.quaternion);
      const v = red.mode === 'rise' ? new THREE.Vector3(rand(-0.25, 0.25), rand(0.4, 0.6), rand(-0.25, 0.25))
        : red.mode === 'hold' ? new THREE.Vector3() : new THREE.Vector3(rand(-4, 4), rand(3, 8), rand(-4, 4));
      if (impulse && red.mode !== 'rise' && red.mode !== 'hold') v.addScaledVector(impulse, (impulseK || 0.6) * rand(0.7, 1.2));
      this.addGib(g, v, look.life || 1.7, red.mat || red.mode !== 'fall' ? red : null);
      if (red.mode === 'rise' || red.mode === 'hold') this.gibs[this.gibs.length - 1].w.multiplyScalar(red.mode === 'hold' ? 0 : 0.08);
    }
    // (its sounds are a finisher's, yours or someone else's: Settings, Audio. Sfx.play reads Sfx.kind;
    // what it starts for later (later, prop) keeps it)
    if (look.extra) {
      Sfx.kind = F ? (killer && !killer.isPlayer ? 'finOther' : 'fin') : null;
      try { look.extra.call(this, agent, c, red); } finally { Sfx.kind = null; }
    }
  },
  addGib(mesh, v, life, red) {
    if (this.gibs.length > 90) this.dropGib(this.gibs.shift());
    mesh.castShadow = true;
    this.group.add(mesh);
    if (red) red.n++;
    this.gibs.push({ mesh, v, w: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life, max: life, red, base: mesh.scale.x });
  },
  /** a finisher's own thing for a while (a balloon, a bolt, a black hole): upd(p, k: 0-1 through it, dt) */
  prop(mesh, life, upd) {
    this.group.add(mesh);
    (this.props || (this.props = [])).push({ mesh, life, max: life, upd, kind: Sfx.kind });
  },
  /** Damage Flashing (Settings, Video, Accessibility): whoever you hit flashes, the Flash Color for a
      moment, then the Base Color, fading out. Their body gets its own copies of its materials the
      first time (they're shared otherwise: every body with that colour) */
  hitFlash(a) {
    if (!Settings.data.dmgFlash || !a || !a.rig || !a.rig.meshes) return;
    (this.hf || (this.hf = new Set())).add(a);
    a.hfT = 0;
  },
  updateHitFlash(dt) {
    if (!this.hf || !this.hf.size) return;
    const S = Settings.data, c = this._hc || (this._hc = new THREE.Color());
    const fc = (this._hfc || (this._hfc = new THREE.Color())).set(S.dmgFlashColor || '#ffffff').multiplyScalar(0.85);
    const bc = (this._hbc || (this._hbc = new THREE.Color())).set(S.dmgFlashBase || '#ff2a44').multiplyScalar(0.7);
    for (const a of this.hf) {
      const t = (a.hfT += dt), done = t >= 0.3 || !a.alive || !a.rig || !S.dmgFlash;
      // the flash for 40 ms, into the base colour by 90 ms, gone by 300 ms
      if (done) c.setRGB(0, 0, 0);
      else if (t < 0.04) c.copy(fc);
      else if (t < 0.09) c.copy(fc).lerp(bc, (t - 0.04) / 0.05);
      else c.copy(bc).multiplyScalar(1 - (t - 0.09) / 0.21);
      if (a.rig) for (const m of a.rig.meshes) {
        let mat = m.material;
        if (!mat || Array.isArray(mat) || !mat.emissive) continue;
        if (!mat.userData.hfOwn) { if (done) continue; mat = m.material = mat.clone(); mat.userData.hfOwn = true; }
        mat.emissive.copy(c);
      }
      if (done) this.hf.delete(a);
    }
  },
  /** later, once (a frozen body shattering) */
  later(t, fn) { (this.laters || (this.laters = [])).push({ t, fn, kind: Sfx.kind }); },
  dropGib(g) {
    this.group.remove(g.mesh);
    if (g.red && --g.red.n <= 0 && g.red.mat) g.red.mat.dispose();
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
    Proj.update(dt);                 // (the RPG's rockets, arrows, daggers: projectiles.js)
    this.updateHitFlash(dt);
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
      const g = this.gibs[i], s = g.red, mode = s ? s.mode : 'fall';
      g.life -= dt;
      const age = g.max - g.life;
      const own = () => { if (s.mat && g.mesh.material !== s.mat) { g.mesh.material = s.mat; g.mesh.castShadow = false; } };
      let fade = mode === 'float' || mode === 'rise';
      if (mode === 'float' && age > 0.12) {
        // red (or a finisher's colour): weightless, slowing down and drifting up, the whole body fading out together
        own();
        const k = Math.exp(-3.2 * dt);
        g.v.x *= k; g.v.z *= k; g.v.y = g.v.y * k + 2.2 * (1 - k);
        g.w.multiplyScalar(Math.exp(-1.5 * dt));
      } else if (mode === 'rise') {          // all together, slowly up (a ghost, a balloon)
        own();
        g.v.y = Math.min(g.v.y + 1.6 * dt, 1.5);
      } else if (mode === 'hold') {          // frozen still, then it shatters
        own();
        if (age < s.hold) { g.v.set(0, 0, 0); g.w.set(0, 0, 0); }
        else {
          if (!g.freed) { g.freed = true; g.v.set(g.mesh.position.x - s.c.x, 0, g.mesh.position.z - s.c.z).normalize().multiplyScalar(rand(3, 6)); g.v.y = rand(2, 6); g.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); }
          g.v.y += GRAVITY * 0.8 * dt;
        }
      } else if (mode === 'pull') {          // into the black hole, shrinking
        own();
        const k = clamp(age / g.max, 0, 1);
        g.v.multiplyScalar(Math.exp(-4 * dt)).addScaledVector(_nd.copy(s.c).sub(g.mesh.position), 9 * dt * (0.3 + k));
        g.mesh.scale.setScalar(Math.max(0.01, (1 - k * k) * g.base));
      } else if (mode === 'melt') {          // down into the floor, squashing and spreading as it goes
        own();
        const k = clamp(age / g.max, 0, 1);
        if (g.y0 === undefined) g.y0 = g.mesh.position.y;
        g.v.set(0, 0, 0); g.w.set(0, 0, 0);
        g.mesh.position.y = g.y0 + ((s.floor || 0) - g.y0) * k * k;
        g.mesh.scale.set(g.base * (1 + k * 0.5), Math.max(0.01, g.base * (1 - k)), g.base * (1 + k * 0.5));
      } else {
        if (s && age > 0.05) own();
        g.v.y += GRAVITY * 0.8 * dt;
      }
      if (fade && s && s.mat) s.mat.opacity = (s.op || 0.9) * clamp(g.life / (g.max - 0.12), 0, 1);      // (its parts share a life: same value)
      g.mesh.position.addScaledVector(g.v, dt);
      g.mesh.rotation.x += g.w.x * dt; g.mesh.rotation.y += g.w.y * dt; g.mesh.rotation.z += g.w.z * dt;
      if (g.mesh.position.y < 0.15 && mode !== 'pull') { g.mesh.position.y = 0.15; g.v.y = Math.abs(g.v.y) * 0.3; g.v.x *= 0.7; g.v.z *= 0.7; g.w.multiplyScalar(0.7); }
      if (!fade && mode !== 'pull' && mode !== 'melt' && g.life < 0.4) g.mesh.scale.setScalar(Math.max(0.01, g.life / 0.4) * g.base);
      if (g.life <= 0) { this.dropGib(g); this.gibs.splice(i, 1); }
    }
    if (this.props) for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      p.life -= dt;
      if (p.life <= 0) { this.group.remove(p.mesh); this.props.splice(i, 1); continue; }
      Sfx.kind = p.kind || null;
      try { p.upd(p, 1 - p.life / p.max, dt); } finally { Sfx.kind = null; }
    }
    if (this.laters) for (let i = this.laters.length - 1; i >= 0; i--) { const l = this.laters[i]; l.t -= dt; if (l.t <= 0) { this.laters.splice(i, 1); Sfx.kind = l.kind || null; try { l.fn(); } finally { Sfx.kind = null; } } }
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
    if (this.props) { for (const p of this.props) this.group.remove(p.mesh); this.props.length = 0; }
    if (this.laters) this.laters.length = 0;
    for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; }
    this.hidePredict();
    Proj.clear();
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
