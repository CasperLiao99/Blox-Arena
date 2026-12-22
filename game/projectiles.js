/* =====================================================================
   projectiles.js — what the RPG, the Bow and the Daggers fire (their ask,
   2026-12-14): a rocket, an arrow, a pair of knives that fly, where the
   guns' shots are hitscan. Each is moved a short step at a time and swept
   along the step against the walls (World.raycast) and the bodies (their
   hit boxes, as Combat.hitscan's, grown by how big round it is).
   It is seen leaving the weapon (the muzzle on screen in first person, the
   body's weapon in third) and flying from there into its real line from the
   eye over its first few units (PROJ_MEET), so it's seen shooting out (their
   ask, 2026-12-14: "all the projectile are not shooting out": it was on that
   line within 4 frames, a dot at the crosshair) and still lands under the
   crosshair as the guns' shots do.
   The rocket flies straight (their ask: "just straight forward"). An
   arrow drops in an arc, flatter and further the more it was charged (it
   flies faster: their ask, 2026-12-14, "the arrow should have Parabola and
   charge will be shoot farther"); a dagger drops a little. Each points the
   way it's going.
   Online: yours is sent to the others ('nade' fx with its weapon id; f: the
   Bow's charge, h: a drawn arrow / the Daggers' left one); theirs fly here
   only to be seen (their games send the hits, Combat.damage).
   ===================================================================== */
'use strict';

const PROJ_DT = 1 / 60;              // (s) the longest step: a dropping arrow's or dagger's curve
// (units) how far each flies before it's on its real line: till then it's seen on the straight way from
// the muzzle to there (never ahead of where it really is), so it crosses the view into the crosshair
const PROJ_MEET = { rocket: 14, arrow: 16, dagger: 10 };
const PROJ_STUCK = 2;                // (s) an arrow or a dagger stays stuck in a wall this long
// the streak behind an arrow and a dagger: length, width, colour, opacity
const PROJ_TRAIL = { arrow: [3.2, 0.05, 0xffffff, 0.62], dagger: [1.6, 0.04, 0xeef3ff, 0.6] };
const _pm = new THREE.Matrix4();
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3(), _pd = new THREE.Vector3(), _pe = new THREE.Vector3();
const _pq = new THREE.Quaternion(), _pcol = new THREE.Color(), _pf = new THREE.Vector3();
const PROJ_FWD = new THREE.Vector3(0, 0, -1);

/* smoke and fire: soft lumpy puffs, each its own size, fade and turn, in one draw call (a pool). A fire puff
   (heat) goes from white-hot through orange to dark red as it ages (heatCol). Each thins away where it meets the
   map behind it (world.js softFade: their call, 2026-12-14, no hard cut along a floor or a wall) */
const PUFF_VS = `
attribute float size; attribute float alpha; attribute vec3 tint; attribute float spin;
uniform float scale;
varying float vA; varying vec3 vC; varying float vS; varying float vZ; varying float vW;
void main() {
  vA = alpha; vC = tint; vS = spin; vW = size;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vZ = -mv.z;
  gl_PointSize = size * scale / max(0.05, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FS = `
uniform sampler2D map;
varying float vA; varying vec3 vC; varying float vS; varying float vZ; varying float vW;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float cs = cos(vS), sn = sin(vS);
  float a = texture2D(map, vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y) + 0.5).a * vA;
  if (a < 0.004) discard;
  a *= softFade(vZ, vW);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vC, a);
}`;
/** a puff's look: soft round lumps about its middle, the whole kept in a soft round edge */
function makeCloudTexture() {
  const S = 128, m = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.28, d = Math.random() * m * 0.42, x = m + Math.cos(a) * d, y = m + Math.sin(a) * d, r = m * (0.22 + Math.random() * 0.3);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(m, m, 0, m, m, m);
  mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(0.55, 'rgba(0,0,0,0.85)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}
/** fire's colour t (0-1) through its life: white-hot, yellow, orange, dark red */
const HEAT = [[0, 1, 0.97, 0.85], [0.3, 1, 0.78, 0.33], [0.65, 0.92, 0.38, 0.1], [1, 0.28, 0.1, 0.05]];
function heatCol(t, out) {
  let i = 1;
  while (i < HEAT.length - 1 && t > HEAT[i][0]) i++;
  const a = HEAT[i - 1], b = HEAT[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  out[0] = a[1] + (b[1] - a[1]) * k; out[1] = a[2] + (b[2] - a[2]) * k; out[2] = a[3] + (b[3] - a[3]) * k;
  return out;
}
const _heat = [0, 0, 0];
function makePuffPool(n, tex, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), tint = new Float32Array(n * 3), spin = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  geo.setAttribute('spin', new THREE.BufferAttribute(spin, 1));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ uniforms: Object.assign({ map: { value: tex }, scale: { value: 400 } }, World.soft.u), vertexShader: PUFF_VS, fragmentShader: SOFT_GLSL + PUFF_FS,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = additive ? 4 : 3;
  return { n, pos, size, alpha, tint, spin, geo, pts, list: [] };
}

const Proj = {
  list: [], group: null, smoke: null, blaze: null, flames: null, streakGeo: null, jetGeo: null, jetMats: null, blasts: {}, tails: {},

  init() {
    this.group = new THREE.Group();
    World.scene.add(this.group);
    this.streakGeo = new THREE.BoxGeometry(1, 1, 1);
    this.streakGeo.translate(0, 0, 0.5);
    const tex = makeCloudTexture();
    // smoke (drawn first), an explosion's fireball over it (FX.explosion: it shows on the white maps), then
    // the glowing fire (added light)
    this.smoke = makePuffPool(300, tex, false);
    this.blaze = makePuffPool(160, tex, false); this.blaze.pts.renderOrder = 4;
    this.flames = makePuffPool(200, tex, true); this.flames.pts.renderOrder = 5;
    this.group.add(this.smoke.pts, this.blaze.pts, this.flames.pts);
    // the rocket's jet (their ask, 2026-12-14: "high quality fire"): open cones out of its back, a white-hot
    // short one in a longer orange one; its wide end at z = 0, its point at z = -1 (a cone's v runs from its
    // wide end (0) to its point (1): the canvas's bottom to its top)
    const jg = new THREE.ConeGeometry(1, 1, 12, 1, true);
    jg.rotateX(-Math.PI / 2); jg.translate(0, 0, -0.5);
    this.jetGeo = jg;
    const jc = document.createElement('canvas');
    jc.width = 8; jc.height = 64;
    const jx = jc.getContext('2d'), jgr = jx.createLinearGradient(0, 64, 0, 0);
    jgr.addColorStop(0, 'rgba(255,255,235,1)'); jgr.addColorStop(0.25, 'rgba(255,220,120,0.9)'); jgr.addColorStop(0.6, 'rgba(255,140,40,0.45)'); jgr.addColorStop(1, 'rgba(255,80,20,0)');
    jx.fillStyle = jgr; jx.fillRect(0, 0, 8, 64);
    const jt = new THREE.CanvasTexture(jc), jm = col => new THREE.MeshBasicMaterial({ map: jt, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.jetMats = [jm(0xffa040), jm(0xffffff)];
  },

  /** owner fires weapon `id` from o (the eye) at velocity vel. opt: mult (the Bow's charge: damage times),
      from (where it's seen leaving: the muzzle), back (the RPG's tube's back end: its blast), remote
      (someone else's, online: only seen here) */
  fire(owner, id, o, vel, opt) {
    if (!this.group) this.init();
    const def = WEAPON_DEFS[id], P = def.proj, op = opt || {};
    const mesh = Assets.projPart(def.model) || new THREE.Group();
    mesh.traverse(m => { if (m.isMesh) m.castShadow = true; });
    this.group.add(mesh);
    if (!(def.model in this.tails)) { const t = Assets.points(def.model).ptail; this.tails[def.model] = t ? t.length() : 0.5; }
    const p = { owner, id, def, P, kind: P.kind, pos: o.clone(), vel: vel.clone(), age: 0, mult: op.mult || 1, remote: !!op.remote,
      mesh, off: op.from ? op.from.clone().sub(o) : new THREE.Vector3(), roll: Math.random() * 6.28, tail: this.tails[def.model],
      stuck: 0, gone: false, landed: false, trail: null, flame: null, fireT: 0, smokeT: 0,
      o: o.clone(), dir: vel.clone().normalize(), meet: PROJ_MEET[P.kind] || 12, along: 0, lat: null };
    // where it's seen leaving, from its real line: how far ahead along it (it waits at the muzzle till it's
    // that far) and how far off to the side (gone by the time it's flown PROJ_MEET)
    p.along = Math.max(0, p.off.dot(p.dir));
    p.lat = p.off.clone().addScaledVector(p.dir, -p.along);
    const T = PROJ_TRAIL[p.kind];
    if (T) {
      // (a charged arrow's streak goes gold with its charge)
      const col = new THREE.Color(T[2]).lerp(new THREE.Color(0xffc93d), clamp(p.mult - 1, 0, 1));
      p.trail = new THREE.Mesh(this.streakGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: T[3], depthWrite: false, toneMapped: false }));
      p.trail.frustumCulled = false; p.trail.visible = false;
      this.group.add(p.trail);
    }
    if (p.kind === 'rocket') {
      p.flame = makeFlashSprite(0.6);       // (its own material: character.js)
      p.flame.visible = true;
      this.group.add(p.flame);
      p.jet = new THREE.Group();
      const jo = new THREE.Mesh(this.jetGeo, this.jetMats[0]), ji = new THREE.Mesh(this.jetGeo, this.jetMats[1]);
      ji.scale.setScalar(0.5); ji.renderOrder = 1; jo.frustumCulled = ji.frustumCulled = false;
      p.jet.add(jo, ji);
      this.group.add(p.jet);
      if (op.back) this.backBlast(op.back, vel);
    }
    this.list.push(p);
    this.draw(p, 0);
    return p;
  },

  /** the RPG's back end: a cloud of smoke and a jet of fire out behind the tube */
  backBlast(at, vel) {
    const b = _pe.copy(vel).normalize().multiplyScalar(-1);
    for (let i = 0; i < 12; i++) {
      const s = rand(2, 7);
      this.puff(this.smoke, at, b.x * s + rand(-1.2, 1.2), b.y * s + rand(-0.6, 1.4), b.z * s + rand(-1.2, 1.2), rand(0.8, 1.4), 0.35, rand(1.2, 2.0), 0.4, 0xc9c9c9, 2.2, 0.6);
    }
    for (let i = 0; i < 6; i++) {
      const s = rand(4, 9);
      this.puff(this.flames, at, b.x * s + rand(-0.8, 0.8), b.y * s + rand(-0.4, 0.8), b.z * s + rand(-0.8, 0.8), rand(0.1, 0.18), 0.35, 0.9, 0.9, 0xffa040, 4, 0);
    }
  },

  /** one puff: where, its velocity, how long it lasts, its size from s0 to s1 (units across), its strongest
      alpha, colour, how fast it slows, how fast it rises; heat: fire, its colour by its age (heatCol). Each
      turned its own way, slowly turning */
  puff(pool, at, vx, vy, vz, life, s0, s1, a0, col, drag, rise, heat) {
    if (pool.list.length >= pool.n) pool.list.shift();
    const c = _pcol.set(col);
    pool.list.push({ x: at.x, y: at.y, z: at.z, vx, vy, vz, life, max: life, s0, s1, a0, r: c.r, g: c.g, b: c.b, drag, rise, heat: !!heat,
      sp: Math.random() * 6.28, sw: (Math.random() - 0.5) * 2.4 });
  },

  update(dt) {
    if (!this.group) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      if (p.stuck > 0) {
        p.stuck -= dt;
        if (p.stuck < 0.3) p.mesh.scale.setScalar(Math.max(0.01, p.stuck / 0.3));
        if (p.on) {              // (in a part that isn't Anchored: hitWall)
          if (!p.on.b.grp.parent) p.stuck = 0;
          p.on.b.grp.updateMatrix(); _pm.multiplyMatrices(p.on.b.grp.matrix, p.on.m).decompose(p.mesh.position, p.mesh.quaternion, _pc);
        }
        if (p.stuck <= 0) this.drop(p, i);
        continue;
      }
      let left = dt;
      while (left > 1e-6 && !p.gone && !(p.stuck > 0)) { const h = Math.min(left, PROJ_DT); left -= h; this.step(p, h); }
      if (p.gone) { this.drop(p, i); continue; }
      if (p.stuck > 0) continue;
      if (p.age >= p.P.life) { if (p.kind === 'rocket') this.explode(p, null); this.drop(p, i); continue; }
      this.draw(p, dt);
    }
    // the puffs (any on screen: the map's depth for their soft edges)
    // (a shot's wisp of smoke is too small to need them: FX.muzzleFx)
    if (this.blaze.list.length || this.flames.list.length || this.smoke.list.some(q => !q.small)) World.soft.want = true;
    const cam = World.camera, H = World.renderer.domElement.height, cp = cam.position;
    const scale = H / 2 / Math.tan(cam.fov * Math.PI / 360);
    for (const pool of [this.smoke, this.blaze, this.flames]) {
      pool.pts.material.uniforms.scale.value = scale;
      let n = 0;
      for (let i = pool.list.length - 1; i >= 0; i--) {
        const q = pool.list[i];
        q.life -= dt;
        if (q.life <= 0) { pool.list.splice(i, 1); continue; }
        const k = Math.exp(-q.drag * dt);
        q.vx *= k; q.vz *= k; q.vy = q.vy * k + q.rise * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      }
      for (const q of pool.list) {
        const t = 1 - q.life / q.max, grow = 1 - (1 - t) * (1 - t);
        pool.pos[n * 3] = q.x; pool.pos[n * 3 + 1] = q.y; pool.pos[n * 3 + 2] = q.z;
        pool.size[n] = q.s0 + (q.s1 - q.s0) * grow;
        // (fire holds its strength half its life, then fades; any puff right by the camera fades away: your own
        // rocket's trail, seen from just behind it, had filled the middle of the screen)
        const near = clamp((Math.hypot(q.x - cp.x, q.y - cp.y, q.z - cp.z) - 0.5) / 3, 0, 1);
        pool.alpha[n] = near * (q.heat ? q.a0 * Math.min(1, t / 0.05) * Math.min(1, (1 - t) / 0.5) : q.a0 * Math.min(1, t / 0.08) * (1 - t));
        if (q.heat) { heatCol(t, _heat); pool.tint[n * 3] = _heat[0]; pool.tint[n * 3 + 1] = _heat[1]; pool.tint[n * 3 + 2] = _heat[2]; }
        else { pool.tint[n * 3] = q.r; pool.tint[n * 3 + 1] = q.g; pool.tint[n * 3 + 2] = q.b; }
        pool.spin[n] = q.sp + q.sw * (q.max - q.life);
        n++;
      }
      pool.geo.setDrawRange(0, n);
      for (const k of ['position', 'size', 'alpha', 'tint', 'spin']) pool.geo.attributes[k].needsUpdate = true;
    }
  },

  step(p, h) {
    const P = p.P, a = _pa.copy(p.pos);
    if (P.gravity) p.vel.y -= P.gravity * h;
    const b = _pb.copy(a).addScaledVector(p.vel, h);
    const hit = this.sweep(p, a, b);
    if (!hit) { p.pos.copy(b); return; }
    p.pos.copy(a).addScaledVector(hit.dir, hit.dist);
    if (hit.agent) this.hitAgent(p, hit);
    else this.hitWall(p, hit);
  },

  /** the step a -> b against the walls and the bodies it can hurt: {dist, dir, agent, head} or null */
  sweep(p, a, b) {
    const d = _pd.copy(b).sub(a), len = d.length();
    if (len < 1e-7) return null;
    d.divideScalar(len);
    const wall = World.raycast(a, d, len);
    let best = wall, who = null, head = false;
    const R = p.P.radius;
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (const ag of G.agents) {
      if (!ag.alive || ag === p.owner || ag.netHidden || !Combat.canHurt(p.owner, ag)) continue;
      const r = (ag.sliding ? 0.7 : 0.58) + R, h = ag.height + 0.05;
      let t1 = (ag.pos.x - r - a.x) * ix, t2 = (ag.pos.x + r - a.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (ag.pos.y - R - a.y) * iy; t2 = (ag.pos.y + h + R - a.y) * iy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (ag.pos.z - r - a.z) * iz; t2 = (ag.pos.z + r - a.z) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      const t0 = Math.max(tmin, 0);
      if (tmax >= t0 && t0 < best) { best = t0; who = ag; head = a.y + d.y * t0 >= ag.pos.y + h - 0.66; }
    }
    if (!who && wall >= len) return null;
    return { dist: best, dir: d, agent: who, head };
  },

  hitAgent(p, hit) {
    const def = p.def, ag = hit.agent, at = p.pos.clone(), dir = hit.dir.clone();
    p.gone = true;
    if (p.kind === 'rocket') {
      // a direct hit: its full damage to them (100), then it goes off on them like a grenade, the blast's
      // own damage (50) to everyone else in it (their numbers, 2026-12-14: "RPG explosion damage is 50 and
      // bodyshot is 100"; Rivals' too). They're thrown with the rest. It's a critical hit, wherever it lands
      // (their ask, 2026-12-14: its damage number as one: 'direct')
      Combat.damage(ag, def.damage * (hit.head ? def.head : 1), p.owner, hit.head, at, p.id, dir, 'direct');
      this.explode(p, ag);
      return;
    }
    const dmg = def.damage * (hit.head ? def.head : 1) * p.mult;
    Combat.damage(ag, dmg, p.owner, hit.head, at, p.id, dir);
    FX.sparks(at, hit.head ? 0xffe14a : 0xff6b6b, 5);
    if (p.owner && p.owner.isPlayer && !p.remote && AdminTools.get('boom')) AdminTools.boom(at, p.owner, p.id);     // (Explosive Hands: admin.js)
  },

  hitWall(p, hit) {
    if (p.kind === 'rocket') { p.gone = true; this.explode(p, null); return; }
    // an arrow or a dagger sticks where it hit, its point in, for a moment
    FX.sparks(p.pos, 0xd8dde6, 3);
    if (p.owner && p.owner.isPlayer && !p.remote && AdminTools.get('boom')) AdminTools.boom(p.pos, p.owner, p.id);     // (Explosive Hands: admin.js)
    Sfx.play('thunk', p.owner && p.owner.isPlayer ? 0.7 : 0.5, p.pos);
    p.pos.addScaledVector(hit.dir, Math.min(0.14, p.tail * 0.25));
    p.stuck = PROJ_STUCK;
    p.landed = true;                           // (seen where it really is now: it's where it hit)
    if (p.trail) p.trail.visible = false;
    this.draw(p, 0);
    // (in a part that isn't Anchored: it knocks it, and goes with it. Their ask, 2026-12-22)
    const at = _pa.copy(p.pos).addScaledVector(hit.dir, -0.4), t = World.surface(at, hit.dir, 0.8, _pb), b = t >= 0 && World.hitCol && World.hitCol.body;
    if (!b) return;
    b.grp.updateMatrix(); p.mesh.updateMatrix();
    p.on = { b, m: new THREE.Matrix4().copy(b.grp.matrix).invert().multiply(p.mesh.matrix) };
    Physics.hit(b, at.addScaledVector(hit.dir, t), hit.dir, Physics.force(p.def, p.mult));
  },

  /** the rocket goes off: fire, smoke, and the blast (Combat.detonate, a grenade's: everyone in it is thrown,
      so you can rocket jump, and every enemy in it takes the blast's damage, the same anywhere in it, but
      the one it hit (direct), who took the rocket's own) */
  explode(p, direct) {
    const def = p.def, at = p.pos.clone().addScaledVector(_pd.copy(p.vel).normalize(), -0.2);
    if (at.y < 0.15) at.y = 0.15;
    // (its fire and smoke: FX.explosion, from Combat.detonate)
    const b = this.blasts[p.id] || (this.blasts[p.id] = { radius: def.blast.radius, damage: def.blast.damage });
    Combat.detonate({ owner: p.owner, id: p.id, def: b, pos: at, skip: direct });
  },

  /** where it's seen: on the way from the muzzle into its real line (PROJ_MEET), then on it; pointed the
      way it's seen going */
  draw(p, dt) {
    const d = p.landed ? Infinity : p.pos.distanceTo(p.o), w = d < p.meet ? 1 - d / p.meet : 0;
    const m = p.mesh;
    m.position.copy(p.pos);
    const v = _pd.copy(p.vel);
    if (w > 0) {
      m.position.addScaledVector(p.lat, w);
      if (d < p.along) m.position.addScaledVector(p.dir, p.along - d);
      v.addScaledVector(p.lat, -p.vel.length() / p.meet);
    }
    if (v.lengthSq() > 1e-8) {
      v.normalize();
      m.quaternion.setFromUnitVectors(PROJ_FWD, v);
      if (p.kind === 'rocket') { p.roll += dt * 9; m.quaternion.multiply(_pq.setFromAxisAngle(PROJ_FWD, p.roll)); }
    }
    const tail = _pc.copy(m.position).addScaledVector(v, -p.tail);
    if (p.trail) {
      const T = PROJ_TRAIL[p.kind], gone = p.landed ? p.age * p.vel.length() : Math.max(0, d - p.along);   // (from the muzzle)
      const L = Math.min(T[0], Math.max(0, gone - p.tail));
      p.trail.visible = L > 0.05 && !(p.stuck > 0);
      if (p.trail.visible) {
        p.trail.position.copy(tail).addScaledVector(v, -L);
        p.trail.lookAt(tail);
        p.trail.scale.set(T[1], T[1], L);
      }
    }
    if (p.flame) {
      // the rocket's motor: a flickering flame at its back, fire spitting out of it, smoke left behind
      p.flame.position.copy(tail).addScaledVector(v, -0.12);
      p.flame.scale.setScalar(rand(0.5, 0.78));
      p.flame.material.rotation = Math.random() * 6.28;
      // its jet, out behind it the other way to where it's seen going, flickering in length and width
      p.jet.position.copy(tail);
      p.jet.quaternion.setFromUnitVectors(PROJ_FWD, _pf.copy(v).negate());
      const jw = 0.075 * rand(0.85, 1.12);
      p.jet.scale.set(jw, jw, rand(0.8, 1.35));
      p.fireT -= dt; p.smokeT -= dt;
      while (p.fireT <= 0) {
        p.fireT += 0.012;
        this.puff(this.flames, tail, -v.x * 6 + rand(-1, 1), -v.y * 6 + rand(-1, 1), -v.z * 6 + rand(-1, 1), rand(0.06, 0.12), 0.32, 0.12, 0.95, Math.random() < 0.5 ? 0xffb347 : 0xffe08a, 3, 0);
      }
      while (p.smokeT <= 0) {
        p.smokeT += 0.009;
        _pe.copy(tail).addScaledVector(v, -rand(0, 0.4));
        this.puff(this.smoke, _pe, rand(-0.35, 0.35), rand(-0.1, 0.5), rand(-0.35, 0.35), rand(0.7, 1.1), 0.22, rand(0.8, 1.2), 0.24, 0xbdbdbd, 1.2, 0.35);
      }
    }
  },

  drop(p, i) {
    this.group.remove(p.mesh);
    if (p.trail) { this.group.remove(p.trail); p.trail.material.dispose(); }
    if (p.flame) { this.group.remove(p.flame); p.flame.material.dispose(); }
    if (p.jet) this.group.remove(p.jet);
    this.list.splice(i, 1);
  },

  clear() {
    if (!this.group) return;
    for (let i = this.list.length - 1; i >= 0; i--) this.drop(this.list[i], i);
    for (const pool of [this.smoke, this.blaze, this.flames]) { pool.list.length = 0; pool.geo.setDrawRange(0, 0); }
  }
};
