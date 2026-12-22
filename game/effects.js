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

/** the scope glint (their picture, 2026-12-14, a Rivals screenshot: the look, not its art; then "make the scope glint
    bigger and remove the black outline and make it shines"): a white-hot bloom over the scope, a ray up and down
    and a faint glitter on the diagonals, and one long thin streak across it, level. Two sprites (the bloom stays
    round, the streak breathes longer and shorter). Light only ever added (additive): on a bright wall it burns
    white. Its cool halo used to be drawn over what's behind, which darkened the game's light walls and sky round
    it: their "black outline" */
const GLINT_STREAK = 7;          // the streak's length, in the bloom's widths
function makeGlintTextures() {
  const S = 256, m = S / 2, b = document.createElement('canvas');
  b.width = b.height = S;
  let g = b.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const glow = g.createRadialGradient(m, m, 0, m, m, m);
  glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.13, 'rgba(255,255,255,0.95)'); glow.addColorStop(0.3, 'rgba(236,246,255,0.5)');
  glow.addColorStop(0.55, 'rgba(214,232,255,0.16)'); glow.addColorStop(1, 'rgba(200,225,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, S, S);
  // a thin diamond through the middle, turned ang, brightest where it crosses
  const ray = (ang, len, w, a) => {
    g.save(); g.translate(m, m); g.rotate(ang);
    const lg = g.createLinearGradient(0, -len, 0, len);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, `rgba(255,255,255,${a})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(0, -len); g.lineTo(w, 0); g.lineTo(0, len); g.lineTo(-w, 0); g.closePath(); g.fill();
    g.restore();
  };
  ray(0, m * 0.98, 5, 0.9);
  ray(Math.PI / 4, m * 0.5, 3, 0.3); ray(-Math.PI / 4, m * 0.5, 3, 0.3);
  const st = document.createElement('canvas'), W = S * 4, H = 64, mx = W / 2, my = H / 2;
  st.width = W; st.height = H;
  g = st.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const streak = (hh, a) => {
    const lg = g.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, 'rgba(200,225,255,0)'); lg.addColorStop(0.25, `rgba(226,240,255,${a * 0.35})`); lg.addColorStop(0.42, `rgba(255,255,255,${a * 0.8})`);
    lg.addColorStop(0.5, `rgba(255,255,255,${a})`); lg.addColorStop(0.58, `rgba(255,255,255,${a * 0.8})`); lg.addColorStop(0.75, `rgba(226,240,255,${a * 0.35})`);
    lg.addColorStop(1, 'rgba(200,225,255,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(0, my); g.lineTo(mx, my - hh); g.lineTo(W, my); g.lineTo(mx, my + hh); g.closePath(); g.fill();
  };
  streak(4, 1); streak(12, 0.4); streak(28, 0.12);
  return { bloom: new THREE.CanvasTexture(b), streak: new THREE.CanvasTexture(st) };
}
/** a flashed face (their picture, 2026-12-15: a blinded player's head lost in a white glow; the look is ours):
    solid white over the head, a soft warm-white haze round it, fading to nothing. Laid over what's behind, not
    added to it: added light burned a bright wall white out to the wall's own edge, a hard line through the haze */
function makeBlindTexture() {
  const S = 128, m = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), gr = g.createRadialGradient(m, m, 0, m, m, m);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,253,0.97)'); gr.addColorStop(0.42, 'rgba(255,254,246,0.8)');
  gr.addColorStop(0.56, 'rgba(255,251,236,0.45)'); gr.addColorStop(0.7, 'rgba(255,248,226,0.18)'); gr.addColorStop(0.85, 'rgba(255,246,220,0.05)'); gr.addColorStop(1, 'rgba(255,245,215,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}
/** an explosion's flash: white-hot in the middle, then yellow, orange, gone */
function makeFireTexture() {
  const S = 128, m = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), gr = g.createRadialGradient(m, m, 0, m, m, m);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.18, 'rgba(255,236,170,0.95)'); gr.addColorStop(0.42, 'rgba(255,170,70,0.6)');
  gr.addColorStop(0.7, 'rgba(230,90,30,0.22)'); gr.addColorStop(1, 'rgba(200,60,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}
/** a tracer's strip: across it (u) a soft glow round a bright thin middle; along it (v) nothing at its tail,
    full at its head (the canvas's top row: v = 1) */
function makeTracerTexture() {
  const W = 32, H = 128, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const along = Math.pow(1 - y / (H - 1), 1.4);
    for (let x = 0; x < W; x++) {
      const s = Math.abs(x - (W - 1) / 2) / ((W - 1) / 2), i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(255 * along * Math.exp(-s * s * 5.5));
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
/* a tracer's wake (FX.init): a strip from uA to uB (along: 0 to 1), its sides (side: -1, 1) pushed out square to
   the line and the camera, as far as the camera is away times uW, so it's as wide on screen near or far; fading in
   from the muzzle, stronger toward its head, a pale middle (uCore) in its colour (uCol) */
const WAKE_VS = `
uniform vec3 uA; uniform vec3 uB; uniform float uW;
attribute float along; attribute float side;
varying float vAlong; varying float vSide;
void main() {
  vec3 p = mix(uA, uB, along);
  vec3 v = cameraPosition - p;
  vec3 x = cross(uB - uA, v);
  float lx = length(x);
  x = lx > 1e-6 ? x / lx : vec3(0.0, 1.0, 0.0);
  p += x * side * uW * max(0.3, length(v));
  vAlong = along; vSide = side;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const WAKE_FS = `
uniform vec3 uCol; uniform vec3 uCore; uniform float uOp;
varying float vAlong; varying float vSide;
void main() {
  float s = vSide * vSide;
  float a = uOp * exp(-s * 3.2) * smoothstep(0.0, 0.05, vAlong) * (0.4 + 0.6 * vAlong);
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(uCol, uCore, exp(-s * 16.0)), a);
}`;
/** the wake's strip: 8 pieces along, two sides */
function makeWakeGeo() {
  const N = 8, along = [], side = [], pos = [], idx = [];
  for (let i = 0; i <= N; i++) for (const s of [-1, 1]) { along.push(i / N); side.push(s); pos.push(0, 0, 0); }
  for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  return g;
}
const FX_LIGHT_T = 0.06, FX_LIGHT_I = 2.6;      // a muzzle flash's light on what's round it: how long, how bright
const EX_WAYS = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
const _ex1 = new THREE.Vector3(), _ex2 = new THREE.Vector3(), _exO = new THREE.Vector3(), _exA = new THREE.Vector3(), _gp = new THREE.Vector3(), _tr1 = new THREE.Vector3(), _tr2 = new THREE.Vector3(), _trm = new THREE.Matrix4();
const _hsl = { h: 0, s: 0, l: 0 }, _white = new THREE.Color(1, 1, 1), _upY = new THREE.Vector3(0, 1, 0), _axX = new THREE.Vector3(1, 0, 0);
const _gl1 = new THREE.Vector3(), _gl2 = new THREE.Vector3(), _gl3 = new THREE.Vector3();
const _bl1 = new THREE.Vector3(), _bl2 = new THREE.Vector3(), _bl3 = new THREE.Vector3(), _blM = new THREE.Matrix4();
// a flashed face's glow, in the head joint's own units (the joint is at the neck; assets.js puts the face 0.31 above
// it): its middle that high, BLIND_FWD toward the face, BLIND_OUT out toward whoever looks (clear of the head, so it's
// over it from any side), BLIND_SIZE across
const BLIND_Y = 0.31, BLIND_FWD = 0.06, BLIND_OUT = 0.45, BLIND_SIZE = 1.7;

/* finishers (charms.js FIN_LOOKS; their ask, 2026-12-08, our own designs): how a body goes. Every one starts from
   the ragdoll (ragdoll.js; their ask, 2026-12-14: "the default finisher should be ragdoll instead of transparent red
   floating up bodypart and other finisher should be base on ragdoll like balloon"), then does its own thing to it.
   rag: the ragdoll's own settings (life: s it's there; float: it drifts up, limp); mat: the one material it turns to,
   wear s in (or its parts, once they let go); copy: a copy of the body in parts going its own way (mode, mat, life,
   op: as below); mode, life, hold: what its parts do once they let go of each other (Ragdoll.release; hold: frozen
   still, then shattering; pull: into one point; melt: down into the floor; rise: all together, slowly up; fall:
   dropping); extra(a, c, red, R): what else happens (R: the ragdoll). Sizes go by the body's height (agent.height).
   The ones from bubbles down: Finisher Pack 2 (their ask, 2026-12-10) */
const FIN_PAINTS = [0xff7a3d, 0x4fe6ff, 0xff4fd8, 0x7dff5a, 0xffe066];
/** a flat round mark on the floor (a splat, a puddle), growing in, then fading out */
function finSpot(fx, x, y, z, r, color, life, opacity) {
  const m = new THREE.Mesh(fx.discGeo || (fx.discGeo = new THREE.CircleGeometry(1, 28)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.03, z); m.scale.setScalar(0.01);
  fx.prop(m, life, (p, k) => { p.mesh.scale.setScalar(r * Math.min(1, 0.2 + k * 6)); p.mesh.material.opacity = opacity * Math.min(1, (1 - k) / 0.35); if (k > 0.98) p.mesh.material.dispose(); });
  return m;
}
const finMat = (c, o) => () => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, opacity: 0.9, depthWrite: false }, o));
const finLin = c => new THREE.Color(c).convertSRGBToLinear();          // (as written: the output is sRGB)
const finStd = (c, o) => () => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.35, metalness: 0.2 }, o, { color: finLin(c) }, o && o.emissive !== undefined ? { emissive: finLin(o.emissive) } : {}));
const _fv = new THREE.Vector3();
/** Bloom's flowers, coming up round a ragdoll where it lies, gone with it */
function finFlowers(fx, R, h) {
  const fl = R.ground(), at = R.centre(new THREE.Vector3()), life = Math.max(0.6, R.life - R.age);
  const stemG = fx.stemGeo || (fx.stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 1, 5).translate(0, 0.5, 0));
  const headG = fx.bloomGeo || (fx.bloomGeo = new THREE.IcosahedronGeometry(1, 0));
  const stemM = new THREE.MeshStandardMaterial({ color: finLin(0x3f9e3c), roughness: 0.8 });
  const mats = [0xff8fcf, 0xffffff, 0xffd23a, 0xff5fa2].map(col => new THREE.MeshStandardMaterial({ color: finLin(col), roughness: 0.55, emissive: finLin(col), emissiveIntensity: 0.12 }));
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group(), sh = h * rand(0.08, 0.18), q = R.p[(Math.random() * R.p.length) | 0];
    const stem = new THREE.Mesh(stemG, stemM), head = new THREE.Mesh(headG, pick(mats));
    stem.scale.y = sh; head.position.y = sh; head.scale.set(h * 0.045, h * 0.022, h * 0.045);
    g.add(stem, head);
    g.position.set(q.x + rand(-0.45, 0.45), fl, q.z + rand(-0.45, 0.45));
    g.rotation.set(rand(-0.2, 0.2), rand(0, 6.28), rand(-0.2, 0.2));
    g.scale.setScalar(0.01);
    const t0 = rand(0, 0.3);
    fx.prop(g, life, (p, k) => {
      const t = k * life, s = clamp((t - t0) / 0.3, 0, 1), e = clamp((life - t) / 0.3, 0, 1);
      p.mesh.scale.setScalar(Math.max(0.01, (1 - Math.pow(1 - s, 3)) * e));
    });
  }
  fx.later(life + 0.05, () => { stemM.dispose(); for (const m of mats) m.dispose(); });
  fx.particles(at, 0xff8fcf, 14, 1.2, 1.4, -1.5, 0.6);
}
const FIN_FX = {
  // the usual: a ragdoll in their own colours, lying there a moment, then fading
  '': {},
  confetti: { extra(a, c) {
    for (const col of [0xff5fa2, 0x4fe6ff, 0xffe066, 0x7dff8a, 0xb45cff, 0xffffff]) this.particles(c, col, 12, 11, 1.7, GRAVITY * 0.15, 1.3);
    Sfx.play('pin', 0.6, c);
  } },
  flowers: { extra(a, c, red, R) {      // they fall, and flowers come up round them, petals lifting off
    for (const col of [0xff8fcf, 0xffffff, 0xffd23a, 0xff5fa2]) this.particles(c, col, 12, 5, 1.6, -2, 0.8);
    this.onRag(R, 0.55, () => finFlowers(this, R, a.height || STAND_HEIGHT));
  } },
  coins: { wear: 0.05, mat: finStd(0xffc23d, { metalness: 0.85, roughness: 0.25, emissive: 0x4a3000 }), extra(a, c) {      // turned to gold as they fall, coins spilling
    this.particles(c, 0xffd23a, 44, 10, 1.2, GRAVITY * 0.6, 1.4); this.ring(a.pos, 0xffc23d, 0.5, 4); Sfx.play('shell', 0.8, c);
  } },
  balloon: { rag: { life: 3.9 }, extra(a, c, red, R) {      // a balloon tied to their hand carries them off, limp, then pops and drops them
    const h = a.height || STAND_HEIGHT, grp = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(h * 0.13, 18, 14), new THREE.MeshStandardMaterial({ color: finLin(0xff4f6d), roughness: 0.25 }));
    b.scale.set(1, 1.2, 1); b.position.y = h * 0.62;
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h * 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    str.position.y = h * 0.25;
    grp.add(b, str);
    const w = R.p[RAG_HAND];
    grp.position.set(w.x, w.y, w.z);                     // (the string's end, in their hand)
    R.pin = { i: RAG_HAND, at: grp.position };
    this.prop(grp, 2.45, (p, k, dt) => {
      p.v = Math.min((p.v || 0) + 1.5 * dt, 1.6);
      p.mesh.position.y += p.v * dt; p.mesh.position.x += Math.sin(k * 6) * 0.25 * dt;
      p.mesh.rotation.z = Math.sin(k * 14) * 0.1;
    });
    this.later(2.45, () => {
      R.pin = null;
      const at = grp.position.clone(); at.y += h * 0.62;
      this.particles(at, 0xff4f6d, 26, 6, 0.5, GRAVITY * 0.3); Sfx.play('pin', 0.7, at);
      b.geometry.dispose(); b.material.dispose(); str.geometry.dispose(); str.material.dispose();
    });
  } },
  cubes: { extra(a, c, red, R) {      // they burst into cubes as they fall
    this.onRag(R, 0.3, () => {
      const h = a.height || STAND_HEIGHT, geo = this.cubeGeo || (this.cubeGeo = new THREE.BoxGeometry(1, 1, 1));
      const cr = { mat: new THREE.MeshStandardMaterial({ color: finLin(0x4fe6ff), emissive: finLin(0x0b5e70), roughness: 0.3 }), n: 0, mode: 'fall' };
      const at = R.centre(new THREE.Vector3());
      for (const pt of R.parts) if (!pt.face) for (let i = 0; i < 2; i++) {
        const g = new THREE.Mesh(geo, cr.mat);
        g.scale.setScalar(h * rand(0.05, 0.1));
        g.position.copy(pt.mesh.position).add(_fv.set(rand(-0.15, 0.15), rand(-0.15, 0.15), rand(-0.15, 0.15)));
        const v = g.position.clone().sub(at).multiplyScalar(4).add(_fv.set(rand(-2, 2), rand(3, 8), rand(-2, 2)));
        this.addGib(g, v, rand(1.1, 1.6), cr);
      }
      this.ring(_fv.set(at.x, R.ground(), at.z), 0x4fe6ff, 0.45, 4);
      R.end();
      this.particles(at, 0x4fe6ff, 30, 7, 0.8, GRAVITY * 0.3); Sfx.play('pin', 0.5, at);
    });
  } },
  ghost: { copy: { mode: 'rise', life: 2.2, op: 0.82, mat: finMat(0x8fb8ff, { opacity: 0.82 }) }, extra(a, c) {      // their spirit rises out of the body as it drops
    this.particles(c, 0xa9c8ff, 30, 2.5, 1.6, -1, 0.7); this.particles(c, 0xffffff, 14, 2, 1.2, -1, 0.5);
  } },
  freeze: { mode: 'hold', hold: 0.55, life: 1.6, mat: finStd(0xbfeaff, { roughness: 0.08, metalness: 0.1, emissive: 0x1a4a66 }), extra(a, c, red, R) {      // frozen solid as they fall, then shattering
    this.particles(c, 0xffffff, 16, 2, 0.6, 0);
    this.onRag(R, 0.3, () => { R.centre(red.c); R.release(red, 1.6, 0); this.particles(red.c, 0xffffff, 14, 2, 0.5, 0); Sfx.play('pin', 0.3, red.c); });
    this.later(0.85, () => { this.particles(red.c, 0xbfeaff, 40, 8, 0.9, GRAVITY * 0.5); this.particles(red.c, 0xffffff, 20, 6, 0.7, GRAVITY * 0.4); Sfx.play('slashHit', 0.6, red.c); });
  } },
  bolt: { wear: 0, mat: finStd(0x1c1a18, { roughness: 0.9 }), extra(a, c, red, R) {      // struck by lightning: charred, thrown up, twitching
    R.shock = 0.5; R.push(0, 4, 0);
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
  void: { mode: 'pull', life: 1.0, mat: finStd(0x3a0a6e, { emissive: 0x2a0050 }), extra(a, c, red, R) {      // pulled off their feet into a black hole
    R.pull = { c, k: 26 };
    this.onRag(R, 0.3, () => R.release(red, 1.0, 1));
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
  bubbles: { rag: { float: true, life: 3.4 }, extra(a, c, red, R) {      // carried up limp in a big soap bubble, which pops and drops them
    const h = a.height || 5, geo = this.bubbleGeo || (this.bubbleGeo = new THREE.SphereGeometry(1, 18, 12));
    const m = new THREE.MeshStandardMaterial({ color: finLin(0xd8f6ff), roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.42, depthWrite: false });
    const big = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: finLin(0xd8f6ff), roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.26, depthWrite: false }));
    const at = new THREE.Vector3();
    big.scale.setScalar(0.01);
    this.prop(big, 2.3, (p, k) => {
      if (p.popped) return;
      R.centre(at); p.mesh.position.copy(at);
      p.mesh.scale.setScalar(Math.max(0.01, h * 0.5 * (1 - Math.pow(1 - Math.min(1, k * 5), 3)) * (1 + 0.04 * Math.sin(k * 40))));
      if (k > 0.98 || R.dead) {
        p.popped = true; p.mesh.visible = false; R.float = false; p.mesh.material.dispose();
        this.particles(at, 0xe8fbff, 30, 0.9 * h, 0.4, 0); this.particles(at, 0xbff0ff, 12, 0.5 * h, 0.6, GRAVITY * 0.3); Sfx.play('pin', 0.55, at);
      }
    });
    for (let i = 0; i < 18; i++) {      // (little ones, drifting up and popping)
      const b = new THREE.Mesh(geo, m), r = h * rand(0.025, 0.07), vx = rand(-0.12, 0.12) * h, vz = rand(-0.12, 0.12) * h, ph = rand(0, 6), up = h * rand(0.22, 0.4);
      b.scale.setScalar(r);
      b.position.set(c.x + rand(-0.14, 0.14) * h, a.pos.y + rand(0.1, 0.95) * h, c.z + rand(-0.14, 0.14) * h);
      this.prop(b, rand(0.7, 1.9), (p, k, dt) => {
        p.mesh.position.x += (vx + Math.cos(k * 11 + ph) * 0.1 * h) * dt; p.mesh.position.y += up * dt; p.mesh.position.z += vz * dt;
        p.mesh.scale.setScalar(r * (1 + 0.06 * Math.sin(k * 30 + ph)));
        if (k > 0.96 && !p.popped) { p.popped = true; p.mesh.visible = false; this.particles(p.mesh.position, 0xe8fbff, 7, 0.5 * h, 0.25, 0); }
      });
    }
    this.later(2, () => m.dispose());
    this.particles(c, 0xbff0ff, 20, 0.6 * h, 0.6, -2);
    Sfx.play('pin', 0.35, c);
  } },
  paint: { wear: 0.05, mat: () => finStd(pick(FIN_PAINTS), { roughness: 0.22, metalness: 0 })(), extra(a, c, red) {      // a burst of wet paint: covered in it as they fall, splats on the floor
    const h = a.height || 5, col = red.mat.color.clone().convertLinearToSRGB().getHex();
    for (let i = 0; i < 7; i++) { const ang = rand(0, Math.PI * 2), d = i ? rand(0.25, 0.75) * h : 0; finSpot(this, a.pos.x + Math.cos(ang) * d, a.pos.y, a.pos.z + Math.sin(ang) * d, (i ? rand(0.07, 0.16) : 0.3) * h, col, rand(2.2, 2.8), 0.92); }
    this.particles(c, col, 50, 2.6 * h, 0.9, GRAVITY * 0.55); this.particles(c, 0xffffff, 10, 1.2 * h, 0.4, GRAVITY * 0.4);
    Sfx.play('land', 0.6, c);
  } },
  melt: { mode: 'melt', life: 1.2, mat: finStd(0x7dff5a, { roughness: 0.12, metalness: 0, emissive: 0x174f0c }), extra(a, c, red, R) {      // they fall, then melt down into a puddle of goo
    const h = a.height || 5;
    this.onRag(R, 0.45, () => {
      const at = R.centre(new THREE.Vector3());
      red.floor = Math.max(0, R.ground());
      R.release(red, 1.2, 0);
      finSpot(this, at.x, red.floor, at.z, 0.42 * h, 0x4fd13a, 2.4, 0.9);
      this.particles(at, 0x7dff5a, 26, 0.5 * h, 1.0, GRAVITY * 0.4);
      Sfx.play('land', 0.4, at);
    });
  } },
  fireworks: { extra(a, c, red, R) {      // shot up into the sky, tumbling, sparks behind them, and bursting there
    const h = a.height || 5, at = new THREE.Vector3();
    R.push(rand(-1, 1), h * 4.4, rand(-1, 1)); R.spin(7);
    this.particles(c, 0xffffff, 26, 1.2 * h, 0.4, 0); this.ring(a.pos, 0xff4fd8, 0.4, 3);
    Sfx.play('boom', 0.2, c);
    this.prop(new THREE.Object3D(), 0.55, () => { if (!R.dead) this.particles(R.centre(at), 0xffd27a, 2, 0.12 * h, 0.35, -2); });
    this.onRag(R, 0.55, () => {
      const o = R.centre(new THREE.Vector3());
      R.end();
      this.particles(o, 0xffffff, 30, 1.2 * h, 0.4, 0); Sfx.play('pin', 0.4, o);
      FIN_PAINTS.forEach((col, i) => this.later(i * 0.08, () => {
        const b = new THREE.Vector3(o.x + rand(-1, 1) * h * 0.4, o.y + rand(-0.3, 1) * h * 0.4, o.z + rand(-1, 1) * h * 0.4);
        this.particles(b, col, 44, 1.5 * h, 1.1, GRAVITY * 0.07); this.particles(b, 0xffffff, 12, 1.1 * h, 0.45, 0);
        Sfx.play('pin', 0.3, b);
      }));
    });
  } },
  meteor: { extra(a, c, red, R) {      // a burning rock out of the sky, right on them: it throws the body, charred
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
      this.particles(c, 0xffd27a, 30, 1.6 * h, 0.8, GRAVITY * 0.5);
      Sfx.play('boom', 0.6, to);
      if (!R.dead) { R.blast(to, h * 5); R.wear(finStd(0x2a1d16, { roughness: 0.9, emissive: 0x3a1004 })()); }
    });
  } }
};

// bullet holes (their ask, 2026-12-14: "the shot walls or floor should have bullet hole for a few seconds"): a dark
// mark where a shot ends on the world, turned any way about its face, there HOLE_LIFE s and fading over the last
// HOLE_FADE; the newest HOLE_N at once (the oldest goes first). They darken what's under them (multiplied), so
// they suit any colour of wall
const HOLE_N = 128, HOLE_LIFE = 6, HOLE_FADE = 1.5, HOLE_SIZE = 0.2;
const _bhD = new THREE.Vector3(), _bhN = new THREE.Vector3(), _bhP = new THREE.Vector3(), _bhS = new THREE.Vector3(), _bhO = new THREE.Vector3();
const _bhZ = new THREE.Vector3(0, 0, 1), _bhQ = new THREE.Quaternion(), _bhR = new THREE.Quaternion(), _bhM = new THREE.Matrix4();
const _bhC = new THREE.Color(), _bh0 = new THREE.Matrix4().makeScale(0, 0, 0);

const FX = {
  group: null,
  tracers: [], tracerGeo: null,
  rings: [], booms: [], gibs: [], nades: [], rags: [],
  P: null,
  pred: null,

  init() {
    this.group = new THREE.Group();
    World.scene.add(this.group);
    // bullet streaks (their ask, 2026-12-14: a better bullet trail): a flat strip from z = 0 (its tail) to
    // z = 1 (its head), turned about its line to face the camera (updateTracer): a soft glow in the shot's
    // colour round a thin bright middle (a child strip, drawn after it), fading from the head back. Behind it
    // (their ask again, "cool bullet trail"): its wake, a thin glowing line from the muzzle to where the streak
    // is, then to where it hit, fading away a moment after (WAKE_VS: as wide on screen near or far)
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1], 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    tg.setIndex([0, 2, 1, 1, 2, 3]);
    this.tracerGeo = tg;
    const tt = makeTracerTexture();
    for (let i = 0; i < 48; i++) {
      const mk = () => { const s = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ map: tt, color: 0xfff1a8, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); s.frustumCulled = false; return s; };
      const m = mk(), core = mk();
      core.scale.set(0.3, 1, 1); core.renderOrder = 1;
      m.add(core);
      m.visible = false;
      this.group.add(m);
      const wu = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uW: { value: 0.004 },
        uCol: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uOp: { value: 0 } };
      const wm = new THREE.Mesh(this.wakeGeo || (this.wakeGeo = makeWakeGeo()), new THREE.ShaderMaterial({ uniforms: wu, vertexShader: WAKE_VS,
        fragmentShader: WAKE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      wm.frustumCulled = false; wm.visible = false; wm.renderOrder = 1;
      this.group.add(wm);
      this.tracers.push({ mesh: m, core, wm, wu, life: 0, age: 0, wake: 0, wa: 0, a: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, d: 0, trail: 2.5, w: 0.035 });
    }
    // a muzzle flash's light on what's round it (muzzleFx): one, always there, unlit till a shot (so lighting it
    // changes no shaders); seen by the soft effects' depth pass too (world.js initSoft); none on Low quality
    this.light = new THREE.PointLight(0xffa64a, 0, 10, 2);
    this.light.layers.enable(1);
    this.light.visible = World.flashLights();
    this.group.add(this.light);
    this.lightT = 0; this.lightMine = false;
    const rg = new THREE.RingGeometry(0.34, 0.6, 28);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      m.visible = false;
      this.group.add(m);
      this.rings.push({ mesh: m, life: 0, max: 1 });
    }
    // an explosion's flash (explosion): a fire glow facing you, growing fast, gone in a moment
    const ft = makeFireTexture();
    for (let i = 0; i < 6; i++) {
      // (soft: it thins away where it meets the map behind it, as the smoke and the fire do)
      const s = new THREE.Sprite(softSprite(new THREE.SpriteMaterial({ map: ft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
      s.visible = false; s.renderOrder = 6;
      this.group.add(s);
      this.booms.push({ mesh: s, life: 0, max: 1, r: 1 });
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

  /** a bright streak (length `trail`) that flies from the muzzle a to the hit point b. Its glow: the colour
      made deeper (it shows on the white maps); its middle: the colour made paler */
  tracer(a, b, color, width, trail) {
    const t = this.tracers.find(x => x.life <= 0) || this.tracers[0];
    const len = a.distanceTo(b);
    if (len < 0.3) return;
    t.a.copy(a);
    t.dir.copy(b).sub(a).divideScalar(len);
    t.len = len; t.d = 0; t.age = 0;
    t.trail = (trail || 2.5) * 1.6; t.w = (width || 0.035) * 4.6;
    const glow = t.mesh.material.color.set(color || 0xfff1a8), hsl = glow.getHSL(_hsl);
    glow.setHSL(hsl.h, Math.min(1, hsl.s + 0.45), Math.max(0.5, hsl.l - 0.14));
    t.core.material.color.set(color || 0xfff1a8).lerp(_white, 0.6);
    t.mesh.visible = false;
    // its wake: how long it lasts, its strongest, how wide (a sniper's longer, stronger, wider), its colours
    const big = (width || 0.035) >= 0.05, px = innerHeight / 2 / Math.tan(World.camera.fov * Math.PI / 360);
    t.wake = big ? 0.55 : 0.24; t.wa = big ? 0.8 : 0.6;
    t.wu.uW.value = (big ? 3.4 : 2.2) / px;
    t.wu.uA.value.copy(a); t.wu.uB.value.copy(a);
    t.wu.uCol.value.copy(glow); t.wu.uCore.value.copy(t.core.material.color);
    t.wm.visible = false;
    t.life = 1;
  },
  updateTracer(t, dt) {
    t.d += 330 * dt;                         // bullet speed (units/s)
    t.age += dt;
    const head = Math.min(t.d, t.len);
    const tail = Math.max(0, Math.min(t.d - t.trail, t.len));
    // the wake: from the muzzle to the streak's head, fading out
    const wk = t.wake > 0 ? 1 - t.age / t.wake : 0;
    if (wk > 0) {
      t.wu.uB.value.copy(t.a).addScaledVector(t.dir, head);
      t.wu.uOp.value = t.wa * Math.pow(wk, 1.5);
      t.wm.visible = head > 0.2;
    } else t.wm.visible = false;
    if (tail >= t.len - 0.01) { t.mesh.visible = false; if (wk <= 0) t.life = 0; return; }
    const m = t.mesh, L = Math.max(0.01, head - tail);
    m.position.copy(t.a).addScaledVector(t.dir, tail);
    // turned about its line, its face to the camera: y (the strip's face) the way to the camera, square to the line
    const c = _tr1.copy(World.camera.position).sub(m.position).addScaledVector(t.dir, -L / 2);
    c.addScaledVector(t.dir, -c.dot(t.dir));
    if (c.lengthSq() < 1e-10) c.crossVectors(t.dir, Math.abs(t.dir.y) < 0.9 ? _upY : _axX);
    c.normalize();
    _trm.makeBasis(_tr2.crossVectors(c, t.dir), c, t.dir);
    m.quaternion.setFromRotationMatrix(_trm);
    m.scale.set(t.w, 1, L);
    const f = t.d < t.len ? 1 : clamp(1 - (t.d - t.len) / t.trail, 0, 1);
    m.material.opacity = 0.95 * f; t.core.material.opacity = f;
    m.visible = true;
  },

  /** a shot's flash at the muzzle (p, in the world; who: the shooter): its light on what's round it, a moment (the
      one light goes to the latest shot, the player's own over anyone else's still lit, someone else's only near
      enough to see; none on Low quality), and a wisp of smoke (one every 70 ms at most from a gun on full auto).
      Your own: not with Hide Muzzle Flash (Settings) */
  muzzleFx(p, who) {
    const mine = !!(who && who.isPlayer);
    if (mine && Settings.data.hideMuzzleFlash) return;
    const L = this.light;
    if (L && L.visible && (mine || !(this.lightT > 0 && this.lightMine)) && (mine || World.camera.position.distanceToSquared(p) < 45 * 45)) {
      L.position.copy(p); this.lightT = FX_LIGHT_T; this.lightMine = mine;
    }
    const now = performance.now();
    if (who && now - (who.wispAt || 0) < 70) return;
    if (who) who.wispAt = now;
    if (!Proj.group) Proj.init();
    Proj.puff(Proj.smoke, p, rand(-0.25, 0.25), rand(0.35, 0.8), rand(-0.25, 0.25), rand(0.45, 0.8), 0.14, rand(0.55, 0.85), 0.2, 0xdcdcdc, 3, 0.5);
    Proj.smoke.list[Proj.smoke.list.length - 1].small = true;      // (too small for the soft edges' depth pass: projectiles.js)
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

  /** an explosion (their ask, 2026-12-14: "more high quality"): a flash, a fireball of rolling fire going
      from white-hot to dark red, thick smoke rising and spreading after it, sparks, embers and bits thrown
      out, a shock ring along the ground (Proj's puffs: projectiles.js). It's where it went off (their call,
      2026-12-14: not lifted off the floor, "if its next to a wall it also just look like cut from the wall"):
      its smoke, fire and flash thin away where they meet the map instead of a hard edge (world.js softFade), and
      they go out away from whatever's close to it, the floor, a wall or a ceiling (felt for along the six ways,
      within its radius), not into it. No scorch (theirs too). flash: a flashbang's: white, no fire */
  explosion(p, radius, flash) {
    const R = radius, away = _exA.set(0, 0, 0);
    let gy = null;
    for (const [x, y, z] of EX_WAYS) {
      const d = World.raycast(p, _ex1.set(x, y, z), R);
      if (d < R) { away.addScaledVector(_ex1, -(1 - d / R)); if (y < 0) gy = p.y - d; }
    }
    // (the ground under the map: the baseplate, at 0)
    if (gy === null && p.y < R) { gy = 0; away.y += 1 - Math.max(0, p.y) / R; }
    const low = gy !== null && p.y - gy < R * 0.6;
    const o = _exO.copy(p);
    // (a way out for each puff: any way, turned away from what's close, a little upward)
    const way = (up) => _ex1.set(rand(-1, 1), rand(-1, 1) + up, rand(-1, 1)).normalize().addScaledVector(away, 1.15).normalize();
    const b = this.booms.find(x => x.life <= 0) || this.booms[0];
    b.mesh.position.copy(o);
    b.mesh.material.color.set(flash ? 0xffffff : 0xfff0d0);
    b.mesh.visible = true;
    b.life = b.max = flash ? 0.3 : 0.22;
    b.r = R * (flash ? 3.2 : 2.6);
    if (flash) { this.particles(p, 0xffffff, 30, 10, 0.45, 0); this.ring(p, 0xffffff, 0.3, R * 1.2); return; }
    if (!Proj.group) Proj.init();
    const P = Proj;
    for (let i = 0; i < 14; i++) {        // the fireball
      const d = way(0.2), at = _ex2.copy(o).addScaledVector(d, R * rand(0, 0.35)), sp = rand(2, 6);
      P.puff(P.blaze, at, d.x * sp, d.y * sp + 1, d.z * sp, rand(0.6, 0.95), R * 0.55, R * rand(1.0, 1.4), 0.95, 0xffffff, 4, 1.5, true);
    }
    for (let i = 0; i < 8; i++) {         // its white-hot middle
      const d = way(0);
      P.puff(P.flames, o, d.x * 3, d.y * 3, d.z * 3, rand(0.14, 0.26), R * 0.5, R * rand(0.9, 1.2), 0.9, 0xffffff, 5, 0, true);
    }
    for (let i = 0; i < 18; i++) {        // the smoke
      const d = way(0.35), at = _ex2.copy(o).addScaledVector(d, R * rand(0.1, 0.5)), sp = rand(2, 5);
      P.puff(P.smoke, at, d.x * sp, d.y * sp + 0.6, d.z * sp, rand(1.5, 2.6), R * 0.5, R * rand(1.3, 1.9), 0.62, [0x2f2c2a, 0x45413d, 0x5c5752][i % 3], 1.6, 1.1);
    }
    this.particles(o, 0xffd15a, 34, 16, 0.5, GRAVITY * 0.45);      // sparks
    this.particles(o, 0xff6a1a, 20, 8, 1.1, GRAVITY * 0.3);        // embers
    this.particles(o, 0x2b2622, 18, 11, 1.0, GRAVITY * 0.9);       // bits
    if (low) this.ring(_ex2.set(p.x, gy, p.z), 0xffe2b0, 0.45, R * 1.3);      // (a shock ring along the ground)
  },

  /** a body going (their ask, 2026-12-14: "the default finisher should be ragdoll"): it falls limp (ragdoll.js),
      moving as it was, pushed by what killed it (a blast throws it); then the finisher's own way of going, if the
      killer has one on that weapon (charms.js FIN_LOOKS; FIN_FX above) */
  gib(agent, impulse, impulseK, fin, killer) {
    const F = FIN_FX[fin] ? fin : '', look = FIN_FX[F], h = agent.height || STAND_HEIGHT;
    const c = new THREE.Vector3(agent.pos.x, agent.pos.y + h * 0.5, agent.pos.z);
    const red = { mat: look.mat ? look.mat() : null, n: 0, mode: look.mode || 'fall', hold: look.hold || 0, op: look.op, c };
    const push = impulse ? _gp.copy(impulse).multiplyScalar(Math.min(impulseK || 0.6, 1)) : _gp.set(rand(-1, 1), 0, rand(-1, 1));
    const R = red.rag = this.ragdoll(agent, agent.vel || null, push, look.rag);
    if (red.mat && look.wear !== undefined) { if (look.wear <= 0) R.wear(red.mat); else this.onRag(R, look.wear, () => R.wear(red.mat)); }
    if (look.copy) this.gibCopy(agent, look.copy);
    // (its sounds are a finisher's, yours or someone else's: Settings, Audio. Sfx.play reads Sfx.kind;
    // what it starts for later (later, prop) keeps it)
    if (look.extra) {
      Sfx.kind = F ? (killer && !killer.isPlayer ? 'finOther' : 'fin') : null;
      try { look.extra.call(this, agent, c, red, R); } finally { Sfx.kind = null; }
    }
  },
  /** a body falling limp (ragdoll.js); 8 at most, the oldest going first */
  ragdoll(agent, vel, push, opt) {
    const R = new Ragdoll(this, agent, vel, push, opt);
    this.rags.push(R);
    while (this.rags.length > 8) this.rags.shift().end();
    return R;
  },
  updateRags(dt) {
    for (let i = this.rags.length - 1; i >= 0; i--) { const R = this.rags[i]; R.update(dt); if (R.dead) this.rags.splice(i, 1); }
  },
  /** fn t s from now, if the ragdoll R's still there then */
  onRag(R, t, fn) { this.later(t, () => { if (!R.dead) fn(); }); },
  /** a copy of the body in parts as it stands, going its own way (spec: mode, mat, life, op; the Spirit's ghost) */
  gibCopy(agent, spec) {
    const rig = agent.rig, def = Assets.rigDefs.r15, h = agent.height || STAND_HEIGHT;
    const red = { mat: spec.mat(), n: 0, mode: spec.mode, hold: 0, op: spec.op, c: new THREE.Vector3(agent.pos.x, agent.pos.y + h * 0.5, agent.pos.z) };
    for (const part of Assets.r15Parts) {
      const t = Assets.templates[part.mesh], j = rig.joints[part.joint];
      const g = new THREE.Mesh(t.geometry, red.mat);
      g.position.copy(t.position).sub(def.worldPivot[part.joint]).applyMatrix4(j.matrixWorld);
      j.getWorldQuaternion(g.quaternion);
      this.addGib(g, new THREE.Vector3(rand(-0.25, 0.25), rand(0.4, 0.6), rand(-0.25, 0.25)), spec.life || 1.7, red);
      this.gibs[this.gibs.length - 1].w.multiplyScalar(0.08);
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
  /** a scoped Sniper aiming your way glints (its strength: how straight at you). Drawn over everything near it
      (their picture: the bloom covers the head), so it's hidden by a wall between you and its lens by a look
      along the line (World.raycast) instead of by the depth: it fades out and in */
  updateGlints(dt) {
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
      let gl = this.glints.get(a);
      if (!gl) {
        if (!this.glintTex) this.glintTex = makeGlintTextures();
        const sprite = map => {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
          sp.renderOrder = 20;
          this.group.add(sp);
          return sp;
        };
        gl = { bloom: sprite(this.glintTex.bloom), streak: sprite(this.glintTex.streak), seen: 0 };
        this.glints.set(a, gl);
      }
      const clear = World.raycast(at, to, dist) >= dist - 0.5;
      gl.seen = clamp(gl.seen + (clear ? 1 : -1) * (dt || 0.016) * 12, 0, 1);
      const x = Math.min(1, face / 0.95), I = Math.pow(x * x * (3 - 2 * x), 1.5) * gl.seen;
      // (it shimmers: a quick flicker in its size, the streak breathing slower)
      const tw = 1 + 0.09 * Math.sin(G.t * 13 + a.id * 1.7) + 0.05 * Math.sin(G.t * 31 + a.id * 0.9);
      const size = clamp(dist * 0.12, 0.8, 16) * (0.5 + 0.5 * I) * tw;
      gl.bloom.scale.set(size, size, 1);
      gl.streak.scale.set(size * GLINT_STREAK * (0.85 + 0.15 * I) * (1 + 0.12 * Math.sin(G.t * 7.3 + a.id)), size * 0.25, 1);
      gl.bloom.material.opacity = Math.min(1, I * 1.3);
      gl.streak.material.opacity = Math.min(1, I * 1.15);
      gl.bloom.position.copy(at).addScaledVector(to, Math.min(0.4, dist * 0.5));   // just in front of the gun
      gl.streak.position.copy(gl.bloom.position);
      gl.bloom.visible = gl.streak.visible = I > 0.01;
      now.add(a);
    }
    for (const [a, gl] of this.glints) {
      if (now.has(a)) continue;
      gl.bloom.visible = gl.streak.visible = false;
      gl.seen = 0;
      if (!G.agents.includes(a)) {
        for (const sp of [gl.bloom, gl.streak]) { this.group.remove(sp); sp.material.dispose(); }
        this.glints.delete(a);
      }
    }
  },

  // ---------------------------------------------------------------- flashed faces
  /* Their ask (2026-12-15, with a picture of a blinded player, the head lost in a white glow): while a flashbang has
     someone's screen white, everyone else sees it on their face. Strongest seen from the front, a glow over the
     head from behind; walls hide it (it's in the world, depth tested). Whose screen is white: yours (UI.flashT,
     with its fade); someone online, by their game's word (net.js state bit 256: all white), fading as their white
     does once it stops; a bot or a range dummy, its own (Agent.flashT; a bot sees again halfway through the fade) */
  blinds: new Map(), blindTex: null,
  updateBlinds(dt) {
    const cam = World.camera;
    for (const a of G.agents) {
      const head = a.rig && a.rig.joints && a.rig.joints.Head;
      if (!head) continue;
      const want = a.isPlayer ? clamp(UI.flashT / FLASH_FADE, 0, 1) : a.kind === 'remote' ? (a.netBlind ? 1 : 0) : clamp((a.flashT || 0) / (FLASH_FADE * 0.5), 0, 1);
      let bl = this.blinds.get(a);
      if (!bl) {
        if (!(want > 0)) continue;
        if (!this.blindTex) this.blindTex = makeBlindTexture();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.blindTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
        sp.renderOrder = 6;
        bl = { sp, k: 0 };
        this.blinds.set(a, bl);
      }
      if (bl.sp.parent !== head) head.add(bl.sp);           // (on the head: it moves with it, never a frame behind)
      // (online their word comes at once, and goes over FLASH_FADE as their white does; yours and a bot's fade already)
      bl.k = a.kind === 'remote' && want < bl.k ? Math.max(0, bl.k - dt / FLASH_FADE) : want;
      bl.sp.visible = false;
      if (!(bl.k > 0.01) || !a.alive || a.netHidden || !a.rig.root.visible) continue;
      head.updateWorldMatrix(true, false);
      const M = head.matrixWorld, c = _bl1.set(0, BLIND_Y, 0).applyMatrix4(M);
      const to = _bl2.copy(cam.position).sub(c), dist = to.length();
      if (dist < 0.9) continue;                              // (through their eyes: you're inside the head)
      to.divideScalar(dist);
      const x = clamp((_bl3.set(0, 0, -1).transformDirection(M).dot(to) + 0.5) / 1.1, 0, 1), front = x * x * (3 - 2 * x);    // (1: their face is to you)
      const out = to.transformDirection(_blM.copy(M).invert());       // (toward you, in the head's own frame)
      bl.sp.position.set(out.x * BLIND_OUT, BLIND_Y + out.y * BLIND_OUT, -BLIND_FWD + out.z * BLIND_OUT);
      const tw = 1 + 0.04 * Math.sin(G.t * 11 + a.id * 1.3) + 0.025 * Math.sin(G.t * 27 + a.id);     // (it shimmers a little)
      const size = BLIND_SIZE * (0.85 + 0.15 * front) * tw;
      bl.sp.scale.set(size, size, 1);
      bl.sp.material.opacity = bl.k * (0.65 + 0.35 * front);
      bl.sp.visible = true;
    }
    for (const [a, bl] of this.blinds) {
      if (bl.k > 0 && G.agents.includes(a)) continue;
      if (bl.sp.parent) bl.sp.parent.remove(bl.sp);
      bl.sp.material.dispose();
      this.blinds.delete(a);
    }
  },

  /** a shot from o ended at e: if that's on a wall, the floor or a ramp (not the air, nor a body standing clear of
      them), a hole there, on what you see: a floor's tile slab drawn over the ground under it (World.skinTop). On a part
      that isn't Anchored it stays on it as it moves (their ask, 2026-12-22: "the bullet hole should always stay on the
      unanchored part if it get shot"), and J (Physics.force) knocks it */
  bulletHole(o, e, J) {
    const d = _bhD.subVectors(e, o), L = d.length();
    if (!(L > 0.05)) return;
    d.multiplyScalar(1 / L);
    // (looked for from just short of where it ended to just past it)
    const back = Math.min(0.3, L), s = _bhO.copy(o).addScaledVector(d, L - back);
    const t = World.surface(s, d, back + 0.3, _bhN);
    if (t < 0) return;
    const P = _bhP.copy(s).addScaledVector(d, t), body = World.hitCol && World.hitCol.body;
    if (_bhN.y > 0.9 && !body) {
      // a floor: up on the slab drawn over it, where the shot comes through the slab's top (or straight over, if the
      // slab ends before that)
      const top = World.skinTop(P.x, P.z, P.y);
      if (top > P.y + 1e-4) {
        const b = d.y < -1e-3 ? (top - P.y) / -d.y : 0;
        if (b > 0 && b < 3 && World.skinTop(P.x - d.x * b, P.z - d.z * b, P.y) >= top - 1e-4) P.addScaledVector(d, -b);
        else P.y = top;
      }
    }
    const H = this.holes || this.makeHoles(), i = H.next;
    H.next = (i + 1) % HOLE_N;
    _bhQ.setFromUnitVectors(_bhZ, _bhN).multiply(_bhR.setFromAxisAngle(_bhZ, Math.random() * Math.PI * 2));
    const sc = HOLE_SIZE * (0.85 + Math.random() * 0.3);
    _bhM.compose(P.addScaledVector(_bhN, 0.006), _bhQ, _bhS.set(sc, sc, sc));
    H.mesh.setMatrixAt(i, _bhM); H.mesh.instanceMatrix.needsUpdate = true;
    H.mesh.setColorAt(i, _bhC.setRGB(1, 1, 1)); H.mesh.instanceColor.needsUpdate = true;
    H.age[i] = 0;
    H.on[i] = null;
    if (body) {
      body.grp.updateMatrix();
      H.on[i] = { b: body, m: new THREE.Matrix4().copy(body.grp.matrix).invert().multiply(_bhM) };      // (where it is on it)
      if (J > 0) Physics.hit(body, P, d, J);
    }
  },
  /** the holes: one mesh of HOLE_N quads, its picture a dark hole in a scorched ring on white (white: no change) */
  makeHoles() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
    let gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    gr.addColorStop(0, 'rgba(90,86,80,1)'); gr.addColorStop(0.45, 'rgba(150,146,140,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(70,66,60,0.75)'; g.lineWidth = 1.6;          // (a few short cracks out of it)
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.random() * 0.6, r0 = 9, r1 = 15 + Math.random() * 9;
      g.beginPath(); g.moveTo(32 + Math.cos(a) * r0, 32 + Math.sin(a) * r0); g.lineTo(32 + Math.cos(a + 0.12) * r1, 32 + Math.sin(a + 0.12) * r1); g.stroke();
    }
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 11);
    gr.addColorStop(0, 'rgba(14,13,12,1)'); gr.addColorStop(0.75, 'rgba(26,24,22,1)'); gr.addColorStop(1, 'rgba(60,56,52,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 11, 0, Math.PI * 2); g.fill();
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, fog: false });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, HOLE_N);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < HOLE_N; i++) { mesh.setMatrixAt(i, _bh0); mesh.setColorAt(i, _bhC.setRGB(1, 1, 1)); }
    mesh.frustumCulled = false;                  // (its quads are anywhere: its own bounds are the one at the middle)
    mesh.renderOrder = 1;
    this.group.add(mesh);
    return (this.holes = { mesh, next: 0, age: new Float32Array(HOLE_N).fill(-1), on: new Array(HOLE_N).fill(null) });
  },
  /** the holes age: past HOLE_LIFE - HOLE_FADE they pale (their colour pushed past white, the picture with it), then go */
  updateHoles(dt) {
    const H = this.holes;
    if (!H) return;
    let m = false, c = false;
    for (let i = 0; i < HOLE_N; i++) {
      if (H.age[i] < 0) continue;
      const a = (H.age[i] += dt);
      const on = H.on[i];
      if (a >= HOLE_LIFE || (on && !on.b.grp.parent)) { H.age[i] = -1; H.on[i] = null; H.mesh.setMatrixAt(i, _bh0); m = true; continue; }
      if (on) { on.b.grp.updateMatrix(); H.mesh.setMatrixAt(i, _bhM.multiplyMatrices(on.b.grp.matrix, on.m)); m = true; }      // (it goes with its part)
      if (a > HOLE_LIFE - HOLE_FADE) {
        const k = 1 + 7 * Math.pow((a - (HOLE_LIFE - HOLE_FADE)) / HOLE_FADE, 1.5);
        H.mesh.setColorAt(i, _bhC.setRGB(k, k, k)); c = true;
      }
    }
    if (m) H.mesh.instanceMatrix.needsUpdate = true;
    if (c) H.mesh.instanceColor.needsUpdate = true;
  },
  update(dt) {
    Proj.update(dt);                 // (the RPG's rockets, arrows, daggers: projectiles.js)
    this.updateHoles(dt);
    this.updateHitFlash(dt);
    this.updateGlints(dt);
    this.updateBlinds(dt);
    for (const t of this.tracers) if (t.life > 0) this.updateTracer(t, dt);
    if (this.lightT > 0) { this.lightT -= dt; this.light.intensity = this.lightT > 0 ? FX_LIGHT_I * this.lightT / FX_LIGHT_T : 0; }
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
      World.soft.want = true;
      const k = 1 - b.life / b.max;
      b.mesh.scale.setScalar(b.r * (0.35 + 0.65 * Math.min(1, k * 3)));
      b.mesh.material.opacity = k < 0.25 ? 1 : (1 - k) / 0.75;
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
    this.updateRags(dt);              // (the bodies: ragdoll.js)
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
    if (this.holes) { const H = this.holes; for (let i = 0; i < HOLE_N; i++) { H.age[i] = -1; H.on[i] = null; H.mesh.setMatrixAt(i, _bh0); } H.mesh.instanceMatrix.needsUpdate = true; }
    for (const g of this.gibs) this.dropGib(g);
    this.gibs.length = 0;
    for (const R of this.rags) R.end();
    this.rags.length = 0;
    for (const g of this.nades) this.group.remove(g.mesh);
    this.nades.length = 0;
    this.P.list.length = 0;
    if (this.props) { for (const p of this.props) this.group.remove(p.mesh); this.props.length = 0; }
    if (this.laters) this.laters.length = 0;
    for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; t.wm.visible = false; }
    if (this.light) { this.lightT = 0; this.light.intensity = 0; }
    for (const b of this.booms) { b.life = 0; b.mesh.visible = false; }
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
    if (n.immune) { n.total = 0; n.immune = false; }             // (it said IMMUNE: a real hit starts again at 0)
    n.fly = false; n.ft = 0;                                     // (back on the head)
    this.anchor(n, victim);
    n.total += amount; n.hold = 0; n.pop = 0;
    n.txt.textContent = Math.round(n.total);
    n.el.className = 'dmg' + (head ? ' head' : '');
  },
  /** a hit on someone behind their shield (FFA, just back up: their ask, 2026-12-14): "IMMUNE", white, on their head
      and tossed as a number is */
  immune(victim) {
    if (!Settings.data.damageNumbers) return;
    let n = this.live.find(o => o.who === victim);
    if (!n) {
      n = this.pool.find(o => !o.who) || this.live.shift();
      n.who = victim;
      this.live.push(n);
    }
    n.fly = false; n.ft = 0;
    this.anchor(n, victim);
    n.total = 0; n.immune = true; n.hold = 0; n.pop = 0;
    n.txt.textContent = 'IMMUNE';
    n.el.className = 'dmg immune';
  },
  hide(n, i) { n.el.style.opacity = 0; n.who = null; n.immune = false; this.live.splice(i, 1); },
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
