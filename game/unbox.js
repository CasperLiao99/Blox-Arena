/* =====================================================================
   unbox.js — opening a box in the lobby (their ask, 2026-12-09, from their two Rivals videos; our
   own models): what you open drops on the floor beside you, ahead and to the right. A Wrap Box is a
   taped cardboard box: a cutter runs along the tape, the flaps open and what was in it rises out on a
   card. A Charm Capsule wobbles, harder and harder, and pops its lid. A Finisher Pack (1 or 2) is a
   foil pack (their ask, 2026-12-10, from their Rivals video): it stands up, shakes, puffs out of its
   top and tears in two, and the halves fall away.
   The card floats a moment, then flies to you and a ring of its rarity's colour goes out from your
   feet. Open many at once (their ask, 2026-12-10, Rivals' way) and they drop round you, one after
   another (their ask, 2026-12-14: around you, not a block in front of you), and a panel lists all you
   got at the end. Only you see it; what you got is
   yours the moment you open it (progress.js openBoxes), this is the show.
   ===================================================================== */
'use strict';

// (in the units of a person 1.8 tall: it's all scaled to the player)
const UNBOX_AHEAD = 2.4;        // where it lands: this far ahead of you...
const UNBOX_SIDE = 1.5;         // ...and this far to your right (the camera behind you sees it beside you)
const UNBOX_CARD_Y = 1.75;      // the card's height while it floats
const UNBOX_MAX = 10;           // opened at once: at most this many shown (what the rest gave is yours all the same)
const UNBOX_RING = 2.3;        // many: on a ring this far round you...
const UNBOX_ARC = 4.71;         // ...over this much of it (270 degrees: your left, the front, your right; the camera's side open)...
const UNBOX_STEP = 0.7;         // ...this far apart (radians) while it isn't full
const UNBOX_CAM_DIST = 10.5;    // the camera, many: drawn back at least this far...
const UNBOX_CAM_PITCH = -0.45;  // ...and looking down at least this much, to take them all in
const UNBOX_STAGGER = 0.14;     // s between one landing and the next

const Unbox = {
  run: null, icons: {},       // run: what's being opened now { boxId, results, list: one per box shown }

  // ------------------------------------------------------------ the models
  mats: null,
  mat(c, o) {
    const k = c + (o ? JSON.stringify(o) : '');
    this.mats = this.mats || {};
    const lin = v => new THREE.Color(v).convertSRGBToLinear();          // (colours as written: the output is sRGB)
    return this.mats[k] || (this.mats[k] = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o, { color: lin(c) })));
  },
  /** a taped box: { group, flaps: [[pivot, axis, sign]], tape, slit, cutter }; look: its colours by box */
  boxModel(boxId) {
    const fp = BOXES[boxId] && BOXES[boxId].kind === 'fin';
    const tapeC = { box1: '#4fe6ff', box2: '#ff557f', box3: '#ffc23d', fpack: '#b45cff', fpack2: '#ff8a2a' }[boxId] || '#4fe6ff', cb = this.mat(fp ? '#3a3346' : '#c9a36b');
    const W = 0.8, H = 0.55, D = 0.62, th = 0.03, g = new THREE.Group();
    const add = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (parent || g).add(o); return o; };
    add(new THREE.BoxGeometry(W, th, D), cb, 0, th / 2, 0);
    add(new THREE.BoxGeometry(W, H, th), cb, 0, H / 2, D / 2 - th / 2);
    add(new THREE.BoxGeometry(W, H, th), cb, 0, H / 2, -D / 2 + th / 2);
    add(new THREE.BoxGeometry(th, H, D), cb, W / 2 - th / 2, H / 2, 0);
    add(new THREE.BoxGeometry(th, H, D), cb, -W / 2 + th / 2, H / 2, 0);
    add(new THREE.BoxGeometry(W - 0.07, 0.01, D - 0.07), this.mat(fp ? '#1d1a24' : '#8a6a40'), 0, th + 0.006, 0);     // (the inside's floor, darker)
    // the label on its front: which box (W, 2, 3; the finisher packs F and F2)
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96;
    const x = cv.getContext('2d');
    x.fillStyle = tapeC; x.fillRect(0, 0, 128, 96);
    x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 8; x.font = '900 62px Montserrat, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const mark = { box1: 'W', box2: '2', box3: '3', fpack: 'F', fpack2: 'F2' }[boxId] || '';
    x.strokeText(mark, 64, 52); x.fillText(mark, 64, 52);
    const lt = new THREE.CanvasTexture(cv); lt.encoding = THREE.sRGBEncoding;
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.165), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 }));
    lab.position.set(0.2, H * 0.48, D / 2 + 0.002); g.add(lab);
    const flaps = [];
    const flap = (px, pz, w, d, ox, oz, axis, sign, y) => {
      const pv = new THREE.Group(); pv.position.set(px, y, pz); g.add(pv);
      add(new THREE.BoxGeometry(w, th * 0.8, d), cb, ox, 0, oz, pv);
      flaps.push([pv, axis, sign]);
      return pv;
    };
    flap(0, D / 2, W - 0.04, D / 2, 0, -D / 4, 'x', 1, H + th * 0.4);       // the short ones underneath
    flap(0, -D / 2, W - 0.04, D / 2, 0, D / 4, 'x', -1, H + th * 0.4);
    flap(-W / 2, 0, W / 2, D, W / 4, 0, 'z', 1, H + th * 1.3);              // the long ones on top
    flap(W / 2, 0, W / 2, D, -W / 4, 0, 'z', -1, H + th * 1.3);
    const tm = this.mat(tapeC, { roughness: 0.35 });
    const tape = new THREE.Group(); g.add(tape);
    add(new THREE.BoxGeometry(0.11, 0.006, D + 0.02), tm, 0, H + th * 1.9, 0, tape);
    add(new THREE.BoxGeometry(0.11, 0.13, 0.006), tm, 0, H - 0.05, D / 2 + 0.004, tape);
    add(new THREE.BoxGeometry(0.11, 0.13, 0.006), tm, 0, H - 0.05, -D / 2 - 0.004, tape);
    const slit = add(new THREE.BoxGeometry(0.012, 0.004, 1), this.mat('#1a1208'), 0, H + th * 1.9 + 0.004, 0);
    slit.scale.z = 0.001;
    const cutter = new THREE.Group();
    add(new THREE.BoxGeometry(0.05, 0.04, 0.17), this.mat('#ffc23d', { roughness: 0.4 }), 0, 0.06, -0.06, cutter);
    add(new THREE.BoxGeometry(0.008, 0.05, 0.05), this.mat('#d7dde4', { metalness: 0.8, roughness: 0.2 }), 0, 0.02, 0.03, cutter);
    cutter.rotation.x = -0.55; cutter.visible = false;
    g.add(cutter);
    return { group: g, flaps, tape, slit, cutter, H, D };
  },
  /** a capsule: { group, top, inner } (it sits on the floor) */
  capsuleModel() {
    const R = 0.34, g = new THREE.Group(), body = new THREE.Group();
    body.position.y = R; g.add(body);
    const bot = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.mat('#f4f6fa', { roughness: 0.25 }));
    const top = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#7cc8ff').convertSRGBToLinear(), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(R, 0.028, 8, 40), this.mat('#4fe6ff', { roughness: 0.3 }));
    band.rotation.x = Math.PI / 2;
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), this.mat('#ffffff', { roughness: 0.3 }));
    btn.rotation.x = Math.PI / 2; btn.position.set(0, 0, R + 0.02);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
    inner.position.y = 0.06;
    for (const o of [bot, band, btn]) { o.castShadow = o.receiveShadow = true; }
    body.add(bot, top, band, btn, inner);
    return { group: g, body, top, inner, R };
  },
  /** a finisher pack (their ask, 2026-12-10, from their Rivals video: a foil pack that stands up,
      shakes, puffs and tears in two; our own art): { group, body, halves: [left, right], W, H }. Two
      halves from the start, along a zigzag tear down its middle; each: the foil, its front picture,
      the crimped seals at its top and bottom. It stands on its bottom, its front to +z */
  packModel(boxId) {
    const two = BOXES[boxId] && BOXES[boxId].pack === 2;
    const W = 0.62, H = 0.9, C = 0.075, D = 0.016, bt = 0.024, bs = 0.012, A = 0.018, P = 0.075;
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    // the tear: a zigzag down the middle, the same for both halves (so they fit), y from -H/2 to H/2
    const tear = [];
    for (let k = 0, n = Math.round(H / P); k <= n; k++) tear.push([k % 2 ? A : -A, -H / 2 + k * H / n]);
    const tx = y => { const n = tear.length - 1, f = (y + H / 2) * n / H, i = clamp(Math.floor(f), 0, n - 1), k = f - i; return tear[i][0] + (tear[i + 1][0] - tear[i][0]) * k; };
    // a half's outline between y0 and y1 (side: -1 the left, 1 the right); teeth: a crimped edge at
    // the top (1) or the bottom (-1)
    const outline = (side, y0, y1, teeth, gap) => {
      const s = new THREE.Shape(), pts = [];
      pts.push([side * W / 2, y0]);
      if (teeth === 1) { for (let x = W / 2, i = 0; x > 0.02; x -= 0.03, i++) pts.push([side * x, i % 2 ? y1 - 0.016 : y1]); }
      else pts.push([side * W / 2, y1]);
      pts.push([tx(y1) + side * gap, y1]);
      for (let i = tear.length - 1; i >= 0; i--) { const [x, y] = tear[i]; if (y < y1 - 1e-6 && y > y0 + 1e-6) pts.push([x + side * gap, y]); }
      pts.push([tx(y0) + side * gap, y0]);
      if (teeth === -1) { const row = []; for (let x = W / 2, i = 0; x > 0.02; x -= 0.03, i++) row.push([side * x, i % 2 ? y0 + 0.016 : y0]); pts.push(...row.reverse()); }
      s.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
      return s;
    };
    const foil = this.mat(two ? '#ff8a2a' : '#8f45f2', { roughness: 0.26, metalness: 0.2 });
    const seal = this.sealMat || (this.sealMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffcf4a').convertSRGBToLinear(), roughness: 0.3, metalness: 0.35, map: this.ridges() }));
    const art = this.packArt(boxId);
    const front = new THREE.MeshStandardMaterial({ map: art, roughness: 0.32, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -2 });
    const halves = [];
    for (const side of [-1, 1]) {
      const half = new THREE.Group(), cx = side * W / 4, cy = H / 2;
      half.position.set(cx, cy, 0);
      const into = (geo, m, z) => { geo.translate(-cx, 0, z); const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; half.add(o); return o; };
      // (the foil's rounded edge reaches the tear; its picture meets the other half's right on it, no gap)
      const shape = outline(side, -H / 2 + C, H / 2 - C, 0, bs);
      const eg = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 2, curveSegments: 1 });
      into(eg, foil, -D / 2);
      into(new THREE.ShapeGeometry(outline(side, -H / 2 + C, H / 2 - C, 0, 0)), front, D / 2 + bt + 0.0012);
      for (const top of [1, -1]) {
        const sg = new THREE.ExtrudeGeometry(outline(side, top > 0 ? H / 2 - C - 0.01 : -H / 2, top > 0 ? H / 2 : -H / 2 + C + 0.01, top, 0.002), { depth: 0.012, bevelEnabled: false, curveSegments: 1 });
        into(sg, seal, -0.006);
      }
      body.add(half);
      halves.push(half);
    }
    return { group: g, body, halves, W, H };
  },
  /** the seals' crimp: fine ridges across them (a texture, repeated along x) */
  ridges() {
    if (this.ridgeTex) return this.ridgeTex;
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 4;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 16, 4);
    x.fillStyle = '#b8a06a'; x.fillRect(11, 0, 5, 4);
    const t = this.ridgeTex = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.022, 1); t.encoding = THREE.sRGBEncoding;
    return t;
  },
  /** a finisher pack's front (our own art): foil in its colour, a starburst and a round badge with a
      spark, FINISHER over it and PACK (PACK 2) under it. Mapped by the pack's own x, y */
  packArt(boxId) {
    this.packArts = this.packArts || {};
    if (this.packArts[boxId]) return this.packArts[boxId];
    const two = BOXES[boxId] && BOXES[boxId].pack === 2, W = 0.62, H = 0.9, C = 0.075;
    const cv = document.createElement('canvas'); cv.width = 310; cv.height = 450;
    const x = cv.getContext('2d'), w = 310, h = 450, top = C / H * h;
    const [c0, c1, c2] = two ? ['#c2420f', '#ff8a2a', '#ffc46b'] : ['#3d1488', '#8f45f2', '#d39bff'];
    const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c2); gr.addColorStop(0.45, c1); gr.addColorStop(1, c0);
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    // the starburst behind the badge
    x.save(); x.translate(w / 2, h * 0.47);
    for (let i = 0; i < 18; i++) { x.rotate(Math.PI * 2 / 18); x.beginPath(); x.moveTo(0, 0); x.lineTo(-18, -260); x.lineTo(18, -260); x.closePath(); x.fillStyle = i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.04)'; x.fill(); }
    x.restore();
    // foil streaks
    x.save(); x.globalCompositeOperation = 'lighter';
    for (const [o, a, s] of [[-60, 0.16, 46], [70, 0.1, 26], [170, 0.12, 36]]) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o + s, 0); x.lineTo(o + s + 240, h); x.lineTo(o + 240, h); x.closePath(); x.fillStyle = `rgba(255,255,255,${a})`; x.fill(); }
    x.restore();
    // the badge: a white ring, dark inside, a four-point spark in the middle
    const bx = w / 2, by = h * 0.47, R = 74;
    x.beginPath(); x.arc(bx, by, R + 10, 0, Math.PI * 2); x.fillStyle = 'rgba(0,0,0,.35)'; x.fill();
    x.beginPath(); x.arc(bx, by, R, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
    x.beginPath(); x.arc(bx, by, R - 11, 0, Math.PI * 2); const bg = x.createRadialGradient(bx, by - 20, 5, bx, by, R); bg.addColorStop(0, c1); bg.addColorStop(1, c0); x.fillStyle = bg; x.fill();
    x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? 13 : 50; x.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r); }
    x.closePath(); x.fillStyle = '#ffe066'; x.fill(); x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.45)'; x.stroke();
    // the words
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const say = (t, y, px) => { x.font = `900 ${px}px Montserrat, Arial, sans-serif`; x.lineWidth = 9; x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(t, w / 2, y, w - 30); x.fillStyle = '#fff'; x.fillText(t, w / 2, y, w - 30); };
    say('FINISHER', top + 46, 44);
    say(two ? 'PACK 2' : 'PACK', h - top - 50, 50);
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    // (the shapes' own x, y as the picture's place: x -W/2..W/2, y -H/2..H/2)
    t.repeat.set(1 / W, 1 / H); t.offset.set(0.5, 0.5);
    return (this.packArts[boxId] = t);
  },
  /** a box's picture for the menus (cached) */
  icon(boxId) {
    if (this.icons[boxId]) return this.icons[boxId];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.0));
    const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(2, 3, 4); scene.add(dl);
    const kind = BOXES[boxId] && BOXES[boxId].kind, m = kind === 'charm' ? this.capsuleModel() : kind === 'fin' ? this.packModel(boxId) : this.boxModel(boxId);
    if (m.inner) m.inner.material = new THREE.MeshBasicMaterial({ color: '#ffe066' });
    if (kind === 'fin') m.group.rotation.set(0.1, -0.45, 0.07); else m.group.rotation.set(0.42, -0.6, 0);
    scene.add(m.group);
    return (this.icons[boxId] = UI.shoot(scene, m.group, 160, 160, 1.1));
  },

  // ------------------------------------------------------------ the card
  /** the card that comes out: its picture on its rarity's colour, the name, the weapon */
  card(res) {
    const it = Charms.info(res.cat, res.id), rc = RARITIES[it.r].color;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320;
    const x = cv.getContext('2d');
    const draw = img => {
      x.clearRect(0, 0, 256, 320);
      const gr = x.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, rc); gr.addColorStop(1, wrapShade(rc, 0.45));
      wrapRound(x, 6, 6, 244, 308, 26); x.fillStyle = gr; x.fill();
      x.lineWidth = 7; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
      if (img) { const s = Math.min(196 / img.width, 196 / img.height), w = img.width * s, h = img.height * s; x.drawImage(img, 128 - w / 2, 120 - h / 2, w, h); }
      x.textAlign = 'center'; x.lineJoin = 'round';
      x.font = '800 30px Montserrat, Arial, sans-serif'; x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.6)'; x.fillStyle = '#fff';
      x.strokeText(it.name, 128, 262, 230); x.fillText(it.name, 128, 262, 230);
      x.font = '700 19px Montserrat, Arial, sans-serif'; x.lineWidth = 5; x.fillStyle = 'rgba(255,255,255,.9)';
      const sub = WEAPON_DEFS[it.w].name + ' · ' + RARITIES[it.r].name;
      x.strokeText(sub, 128, 294, 230); x.fillText(sub, 128, 294, 230);
    };
    draw(null);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const img = new Image();
    img.onload = () => { draw(img); tex.needsUpdate = true; };
    img.src = Charms.pic(res.cat, res.id);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.125), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
    m.renderOrder = 4;
    return { mesh: m, color: rc, it };
  },

  // ------------------------------------------------------------ playing it
  /** open these boxes (boxId), that gave results ([{ cat, id }]): up to UNBOX_MAX of them land round you
      and open together, a moment apart (their ask, 2026-12-10: many at a time). More than one:
      everything they gave on one panel at the end (showResults) */
  play(boxId, results) {
    this.clear();
    if (!Array.isArray(results)) results = [results];
    const p = G.player, R = { boxId, results, list: [] };
    if (!p || G.state !== 'lobby' || !World.scene) { this.done(R, true); return; }
    // (it's all sized for a person 1.8 tall: scaled to the player)
    const K = (p.height || 5) / 1.8, n = Math.min(results.length, UNBOX_MAX);
    const yaw = G.cam.yaw, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const eye = new THREE.Vector3(p.pos.x, p.pos.y + 0.6 * K, p.pos.z);
    // where they land, along dir from you (want: how far; a wall in the way: closer). One: beside you, ahead
    // and to the right, where the camera behind you sees it. Many (their ask, 2026-12-14: "around player and
    // not just a fixed square in front of the player"): on a ring round you, from your left round the front
    // to your right, one after another, each turned to face you; the side toward the camera is left open
    // (none comes between it and you), and the camera draws back and tips down a little to take them in
    const land = (dir, want) => {
      const hit = World.raycast(eye, dir, want + K);
      return new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z).addScaledVector(dir, hit < want + K ? Math.max(1.2 * K, hit - 0.7 * K) : want);
    };
    const spots = [];
    if (n === 1) {
      const dir = fwd.clone().multiplyScalar(UNBOX_AHEAD).addScaledVector(right, UNBOX_SIDE), want = dir.length() * K;
      spots.push({ at: land(dir.normalize(), want), ry: yaw - 0.4 });       // (its front turned a little toward you)
    } else {
      const span = Math.min(UNBOX_ARC, n * UNBOX_STEP);
      for (let i = 0; i < n; i++) {
        const a = -span / 2 + (i + 0.5) * span / n;                       // (0: straight ahead; below 0: your left)
        const dir = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a));
        spots.push({ at: land(dir, UNBOX_RING * K), ry: Math.atan2(-dir.x, -dir.z) + rand(-0.12, 0.12) });
      }
      const c = G.cam;
      R.cam = { dist: c.targetDist, set: Math.max(c.targetDist, UNBOX_CAM_DIST), pitch: UNBOX_CAM_PITCH, t: 0 };
      c.targetDist = R.cam.set;
    }
    const capsule = BOXES[boxId].kind === 'charm', pack = BOXES[boxId].kind === 'fin';
    for (let i = 0; i < n; i++) {
      const at = spots[i].at;
      const down = World.raycast(new THREE.Vector3(at.x, p.pos.y + 2 * K, at.z), new THREE.Vector3(0, -1, 0), 4 * K);
      at.y = down < 4 * K ? p.pos.y + 2 * K - down : p.pos.y;
      const m = capsule ? this.capsuleModel() : pack ? this.packModel(boxId) : this.boxModel(boxId), root = new THREE.Group();
      root.position.copy(at); root.rotation.y = spots[i].ry; root.scale.setScalar(K);
      root.visible = false;
      m.group.position.y = 3.2;
      root.add(m.group);
      const card = this.card(results[i]);
      card.mesh.visible = false;
      root.add(card.mesh);
      World.scene.add(root);
      if (capsule) m.inner.material.color.set(card.color);
      // (many: smaller cards; each one a moment after the one before)
      R.list.push({ capsule, pack, m, card, res: results[i], at, root, K, t: -i * UNBOX_STAGGER, marks: {}, lead: i === 0,
        cardK: n > 1 ? 0.72 : 1, cardY: UNBOX_CARD_Y, one: results.length === 1 });
    }
    this.run = R;
    Sfx.play('click', 0.6);
  },
  /** what you got, said in words: one, its notice (if the show didn't get to it); many, the panel
      (cut short, a match starting: a word instead) */
  done(R, cut) {
    const res = R.results;
    if (!res.length) return;
    if (res.length === 1) { if (!R.list.length || !R.list[0].shown) this.notice(res[0]); return; }
    if (cut || G.state !== 'lobby' || G.uiOpen) { const b = BOXES[R.boxId]; Tasks.toast(`${b.name} ×${res.length}`, 'Everything in them is yours: put it on in Weapons!', `<img class="ti sq" src="${this.icon(R.boxId)}" alt="">`); return; }
    this.showResults(R.boxId, res);
  },
  /** what one thing was, said in words (also when there's nothing to show it in) */
  notice(res, title) {
    if (!res) return;
    const it = Charms.info(res.cat, res.id);
    if (!it) return;
    const what = res.cat === 'wrap' ? 'Wrap' : res.cat === 'charm' ? 'Charm' : 'Finisher';
    Tasks.toast(title || 'New ' + what, `<b>${escapeHtml(it.name)}</b> for the ${escapeHtml(WEAPON_DEFS[it.w].name)} is yours: put it on in Weapons!`, `<img class="ti sq" src="${Charms.pic(res.cat, res.id)}" alt="">`);
  },
  /** many opened at once: everything they gave on one panel (the login popup's look), best first */
  showResults(boxId, results) {
    const el = $('ubres'), b = BOXES[boxId];
    const list = results.map(r => ({ r, it: Charms.info(r.cat, r.id) })).filter(x => x.it).sort((p, q) => q.it.r - p.it.r || p.it.name.localeCompare(q.it.name));
    el.querySelector('.ur-box').innerHTML = `<div class="ur-t">You got</div><div class="ur-s">${escapeHtml(b.name)} ×${results.length}: it's all yours, put it on in the Weapons menu</div>`
      + `<div class="bv-grid">${list.map(({ r, it }, i) => `<div class="bv-it" style="--rc:${RARITIES[it.r].color};--i:${Math.min(i, 20)}" title="${escapeHtml(it.name)} · ${WEAPON_DEFS[it.w].name} · ${RARITIES[it.r].name}">`
        + `<img src="${Charms.pic(r.cat, r.id)}" alt=""><span>${escapeHtml(it.name)}</span><em>${escapeHtml(WEAPON_DEFS[it.w].name)}</em></div>`).join('')}</div>`
      + '<div class="ur-b"><button class="btn big" data-x>Nice!</button></div>';
    el.onclick = e => { if (e.target.closest('[data-x]') || e.target.classList.contains('ur-bg')) this.closeResults(); };
    el.classList.remove('hidden', 'out');
    G.uiOpen = 'ubres';
    Input.unlock();
    Sfx.play('roundWin', 0.5);
  },
  closeResults() {
    if (G.uiOpen !== 'ubres') return;
    const el = $('ubres');
    el.classList.add('out');
    setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 170);
    G.uiOpen = null;
    Sfx.play('click', 0.5);
  },
  /** all gone at once (a match starting, more boxes): what's left unsaid is said */
  clear() {
    const R = this.run;
    if (!R) return;
    this.run = null;
    this.camBack(R);
    for (const c of R.list) this.drop(c);
    this.done(R, true);
  },
  /** one of them gone */
  drop(c) {
    if (c.gone) return;
    c.gone = true;
    if (c.root.parent) c.root.parent.remove(c.root);
    if (c.lid && c.lid.parent) c.lid.parent.remove(c.lid);
    c.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    if (c.bits) for (const B of c.bits) B.h.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    c.card.mesh.material.map.dispose();
  },
  /** once: true the first time a moment is passed */
  once(c, k) { if (c.marks[k]) return false; c.marks[k] = true; return true; },
  /** every frame: each one on its own clock; when they're all done, what you got is said */
  update(dt) {
    const R = this.run;
    if (!R) return;
    if (G.state !== 'lobby' || !G.player) { this.clear(); return; }
    if (R.cam && (R.cam.t += dt) < 0.9 && G.cam.pitch > R.cam.pitch) G.cam.pitch = damp(G.cam.pitch, R.cam.pitch, 6, dt);
    for (const c of R.list) if (!c.gone) this.step(c, dt);
    if (R.list.every(c => c.gone)) { this.run = null; this.camBack(R); this.done(R, false); }
  },
  /** the camera back as far as it was (unless you've zoomed it since) */
  camBack(R) {
    if (R.cam && G.cam.targetDist === R.cam.set) G.cam.targetDist = R.cam.dist;
    R.cam = null;
  },
  /** one of them. (Everything in it is in its own units, the root's: K world units each.) Only the
      first one makes the sounds of the opening (many at once would be a din) */
  step(c, dt) {
    c.t += dt;
    if (c.t < 0) return;
    c.root.visible = true;
    const t = c.t, g = c.m.group, at = c.at, K = c.K, out = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
    const snd = (k, v, pos) => { if (c.lead) Sfx.play(k, v, pos); };
    // it drops and lands, squashing a little
    if (t < 0.5) g.position.y = 3.2 * (1 - (t / 0.5) * (t / 0.5));
    else {
      g.position.y = 0;
      if (this.once(c, 'land')) { Sfx.play(c.capsule ? 'bounce' : 'land', (c.lead ? 0.8 : 0.3) * (c.pack ? 0.6 : 1), at); FX.dust(at); FX.dust(at); }
      const k = (t - 0.5) / 0.25;
      if (k < 1) { const s = Math.sin(Math.PI * k) * 0.12; g.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5); } else if (!c.marks.card) g.scale.set(1, 1, 1);
    }
    const open = c.capsule ? 2.3 : c.pack ? 2.45 : 2.5;         // (the card comes out)
    if (c.capsule) {
      const b = c.m.body;
      if (t > 0.8 && t < open) {          // wobbling, harder and faster
        const k = (t - 0.8) / (open - 0.8), A = 0.05 + 0.3 * k * k, w = 14 + 14 * k;
        b.rotation.z = Math.sin(t * w) * A; b.rotation.x = Math.cos(t * w * 0.7) * A * 0.5;
        b.position.y = c.m.R + Math.max(0, Math.sin(t * w * 0.5)) * 0.06 * k;
        const tick = Math.floor(t * 4);
        if (this.once(c, 'tk' + tick)) snd('tick', 0.25 + 0.4 * k, at);
      } else { b.rotation.set(0, 0, 0); b.position.y = c.m.R; }
      if (t >= open && this.once(c, 'pop')) {        // the lid pops off (into the world: it flies on its own)
        const lid = c.m.top;
        World.scene.attach(lid);
        c.lid = lid; c.lidV = new THREE.Vector3(rand(-1, 1), 4.5, rand(-1, 1)).multiplyScalar(K); c.lidW = new THREE.Vector3(rand(-6, 6), rand(-3, 3), rand(-6, 6));
        c.m.inner.visible = false;
        Sfx.play('pin', c.lead ? 0.9 : 0.35, at);
        const top = new THREE.Vector3(at.x, at.y + c.m.R * 2 * K, at.z);
        FX.particles(top, c.card.color, 40, 7, 0.9, GRAVITY * 0.35); FX.particles(top, 0xffffff, 18, 6, 0.6, GRAVITY * 0.3);
        FX.ring(at, c.card.color, 0.5, 1.6 * K);
      }
      if (c.lid && c.lid.parent) {
        c.lidV.y += GRAVITY * 0.6 * dt;
        c.lid.position.addScaledVector(c.lidV, dt);
        c.lid.rotation.x += c.lidW.x * dt; c.lid.rotation.y += c.lidW.y * dt; c.lid.rotation.z += c.lidW.z * dt;
        c.lid.material.opacity = Math.max(0, 0.55 * (1 - (t - open) / 0.7));
        if (t - open > 0.7) c.lid.parent.remove(c.lid);
      }
    } else if (c.pack) {
      // a finisher pack (their Rivals video's way): it shakes on its bottom, harder and faster, turning
      // and tipping; a puff out of its top; it tears down the middle and the halves fly apart and fall
      const m = c.m, b = m.body;
      if (t > 0.75 && t < 2.3) {
        const k = clamp((t - 0.75) / 1.45, 0, 1), A = 0.1 + 0.42 * k * k, w = 9 + 17 * k;
        b.rotation.y = Math.sin(t * w) * A;
        b.rotation.z = Math.sin(t * w * 0.77 + 1) * A * 0.3;
        b.position.y = Math.max(0, Math.sin(t * w * 0.5)) * 0.05 * k;
        if (this.once(c, 'tk' + Math.floor(t * 5))) snd('tick', 0.2 + 0.35 * k, at);
      }
      if (t >= 2.2 && this.once(c, 'puff')) {
        const top = c.root.localToWorld(new THREE.Vector3(0, m.H * 0.92, 0));
        for (let i = 0; i < 4; i++) FX.dust(top);
        FX.particles(top, 0xffffff, 22, 2.4, 0.5, 0, 0.6);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
        puff.position.set(0, m.H * 0.94, 0.03);
        c.root.add(puff); c.puff = puff;
        snd('pin', 0.7, at);
      }
      if (c.puff) {
        const pt = clamp((t - 2.2) / 0.42, 0, 1);
        c.puff.scale.setScalar(1 + 2.4 * out(pt)); c.puff.material.opacity = 0.85 * (1 - pt);
        if (pt >= 1) { c.root.remove(c.puff); c.puff.geometry.dispose(); c.puff.material.dispose(); c.puff = null; }
      }
      if (t >= 2.3 && this.once(c, 'tear')) {
        g.updateMatrixWorld(true);
        c.bits = m.halves.map((h, i) => {
          g.attach(h);                 // (out of the shaking, where it is now)
          const s = i ? 1 : -1;        // (the left one comes your way a little)
          return { h, v: new THREE.Vector3(s * rand(1.1, 1.7), rand(1.7, 2.5), i ? rand(-0.3, 0.2) : rand(0.3, 0.6)), w: new THREE.Vector3(rand(-3, 3), rand(-4, 4), s * rand(3, 6)) };
        });
        b.rotation.set(0, 0, 0); b.position.y = 0;
        snd('backstabSwing', 0.8, at);
        const mid = c.root.localToWorld(new THREE.Vector3(0, m.H * 0.55, 0));
        FX.particles(mid, c.card.color, 34, 6, 0.8, GRAVITY * 0.3); FX.particles(mid, 0xffffff, 14, 5, 0.5, GRAVITY * 0.3);
      }
      if (c.bits) {
        const bt = t - 2.3;
        for (const B of c.bits) {
          B.v.y -= 9.8 * dt;
          B.h.position.addScaledVector(B.v, dt);
          B.h.rotation.x += B.w.x * dt; B.h.rotation.y += B.w.y * dt; B.h.rotation.z += B.w.z * dt;
          if (B.h.position.y < 0.05) { B.h.position.y = 0.05; B.v.y = Math.abs(B.v.y) * 0.25; B.v.x *= 0.6; B.v.z *= 0.6; B.w.multiplyScalar(0.5); }
          const f = clamp((bt - 1.1) / 0.4, 0, 1);
          if (f > 0) B.h.scale.setScalar(Math.max(0.001, 1 - f));
        }
        if (bt > 1.55) { for (const B of c.bits) g.remove(B.h); c.bits = null; }
      }
    } else {
      const m = c.m, cu = m.cutter, half = m.D / 2 + 0.06;
      if (t > 0.85 && t < 2.05) {        // the cutter along the tape
        cu.visible = true;
        const k = clamp((t - 1.0) / 0.9, 0, 1), s = clamp((t - 0.85) / 0.15, 0, 1) * clamp((2.05 - t) / 0.15, 0, 1);
        cu.scale.setScalar(Math.max(0.01, s));
        cu.position.set(0, m.H + 0.07, half - 2 * half * k);
        m.slit.scale.z = Math.max(0.001, (m.D + 0.02) * k);
        m.slit.position.z = (m.D + 0.02) / 2 - (m.D + 0.02) * k / 2;
        if (t > 1.0 && this.once(c, 'cut')) snd('magout', 0.7, at);
        if (t > 1.5 && this.once(c, 'cut2')) snd('rack', 0.5, at);
      } else cu.visible = false;
      if (t > 2.05) {                  // the flaps open
        m.tape.visible = false; m.slit.visible = false;
        const k = clamp((t - 2.05) / 0.45, 0, 1), e = 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);     // (ease out, with a little overshoot)
        m.flaps.forEach(([pv, axis, sign], i) => { pv.rotation[axis] = sign * e * (i < 2 ? 1.75 : 2.05); });
        if (this.once(c, 'flaps')) snd('pump', 0.6, at);
      }
    }
    // the card: out, up, floating, always facing you; then to you
    const cm = c.card.mesh, cam = World.camera;
    if (t >= open) {
      if (this.once(c, 'card')) {
        cm.visible = true;
        snd('roundWin', 0.55);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 3.2, 24, 1, true),
          new THREE.MeshBasicMaterial({ color: c.card.color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
        beam.position.set(0, 1.6, 0);
        c.root.add(beam); c.beam = beam;
        if (!c.capsule) FX.particles(new THREE.Vector3(at.x, at.y + 0.6 * K, at.z), c.card.color, 36, 6, 0.9, GRAVITY * 0.3);
      }
      const fly = open + 2.4, k = (t - open) / 0.6;
      if (c.beam) {
        const bt = t - open;
        c.beam.material.opacity = 0.5 * clamp(1 - bt / 1.6, 0, 1); c.beam.scale.set(1 + bt * 0.2, 1, 1 + bt * 0.2);
        if (bt > 1.6) { c.root.remove(c.beam); c.beam.geometry.dispose(); c.beam.material.dispose(); c.beam = null; }
      }
      if (t < fly) {
        cm.position.set(0, 0.35 + (c.cardY - 0.35) * out(k) + (k >= 1 ? Math.sin((t - open) * 2.6) * 0.06 : 0), 0);
        cm.scale.setScalar((0.25 + 0.75 * out(k)) * c.cardK);
        c.from = (c.from || new THREE.Vector3()).copy(cm.position);
      } else if (!c.marks.got) {
        const p = G.player, f = clamp((t - fly) / 0.38, 0, 1);
        const to = c.root.worldToLocal(new THREE.Vector3(p.pos.x, p.pos.y + (p.height || 5) * 0.55, p.pos.z));
        cm.position.lerpVectors(c.from, to, f * f);
        cm.scale.setScalar(Math.max(0.05, 1 - 0.8 * f) * c.cardK);
        if (f >= 1 && this.once(c, 'got')) {
          cm.visible = false;
          const there = new THREE.Vector3(p.pos.x, p.pos.y + (p.height || 5) * 0.55, p.pos.z);
          FX.ring(p.pos, c.card.color, 0.7, 2 * K);
          FX.particles(there, c.card.color, 30, 5, 0.7, GRAVITY * 0.2);
          Sfx.play('pad', c.lead ? 0.8 : 0.35);
          if (c.one) { c.shown = true; this.notice(c.res); }
        }
      }
      // (facing the camera: the root's turn taken off)
      cm.quaternion.copy(c.root.quaternion).invert().multiply(cam.quaternion);
      // what it came in goes away
      const gone = fly + 0.5;
      if (t > gone) { const s = Math.max(0.001, 1 - (t - gone) / 0.5); g.scale.setScalar(s); if (t - gone > 0.5) { c.shown = true; this.drop(c); } }
    }
  }
};
