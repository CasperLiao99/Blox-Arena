/* =====================================================================
   avatar.js — what an avatar wears besides its colours (their ask,
   2026-12-17: the avatar editor is the website's, as Roblox's, and not
   the game's). A face (drawn on the head), a hat and glasses (made here
   of simple shapes, worn on the head joint). Our own: drawn and built
   here, nobody's files.
   The website's Avatar Editor picks them (siteavatar.js) and saves them on
   the account (server.js lookset); the game wears them: a look is the
   colours object every rig gets ({ skin, shirt, pants, face, hat, glasses }),
   assets.js colorRig hands it to Avatar.dress.
   Shared by the game (index.html) and the editor's page (server.js SITE_OWN).
   ===================================================================== */
'use strict';

const AV_FIELDS = ['skin', 'shirt', 'pants', 'face', 'hat', 'glasses'];
const AV_DEF = { skin: '#f5cd30', shirt: '#f4f5f7', pants: '#2b3445', face: 'smile', hat: '', glasses: '' };
const AV_HEX = /^#[0-9a-fA-F]{6}$/;
const AV_SKINS = ['#f5cd30', '#ffdfc4', '#f2c5a0', '#ead2b2', '#e0b48c', '#d6a077', '#cc8e69', '#b07650', '#8c583a', '#6b4329', '#5c3a24', '#3f2a1c',
  '#f2f3f3', '#c7cacf', '#a3a2a5', '#80bbdb', '#7da0ff', '#b4e0b4', '#5fd38d', '#ff9a9a', '#ff6fb5', '#c9a0ff', '#ffe08a', '#ff8c42'];
const AV_SHIRTS = ['#f4f5f7', '#1f2937', '#e84d4d', '#4d7be8', '#44c26b', '#f2b134', '#9b59b6', '#ec6fb4', '#14b8a6', '#f97316', '#0ea5e9', '#84cc16',
  '#7c3aed', '#be123c', '#64748b', '#a16207', '#111111', '#fde68a', '#99f6e4', '#fbcfe8'];
const AV_PANTS = ['#2b3445', '#1f2937', '#3b2f2a', '#334155', '#f4f5f7', '#1e3a8a', '#7c2d12', '#365314', '#0f172a', '#78350f', '#4b5563', '#6b21a8',
  '#9f1239', '#155e75', '#a3a3a3', '#111111', '#e5d3b3', '#57534e', '#1d4ed8', '#15803d'];

// ---------------------------------------------------------------- faces: drawn on a 256 x 128 canvas (the face's strip round the head)
/* The strip goes round the front of the head with the drawing's pixels square on it: AV_FACE_S head units each, so it is
   256 * AV_FACE_S round and 128 * AV_FACE_S high, its middle AV_FACE_Y above the head joint (their ask, 2026-12-17: "the face is
   like squished". It was 0.45 round and 0.6 high, so everything on it was 2.6 times as tall as it was drawn). Faces are
   drawn round x 128 (the front); the eyes at y 50, 24 either side; the mouth below */
const AV_FACE_S = 0.0035, AV_FACE_Y = 0.31, AV_FACE_R = 0.303;
const AV_DRAW = 2;              // (pictures' version: Avatar.key)
const AV_INK = '#1b1b1f';
const avEll = (g, x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
const avLine = (g, pts, w) => { g.lineWidth = w || 7; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
const avEyes = (g, rx, ry, y) => { avEll(g, 104, y || 50, rx || 9, ry || 14); avEll(g, 152, y || 50, rx || 9, ry || 14); };
const avSmile = (g, r, y, w) => { g.lineWidth = w || 7; g.beginPath(); g.arc(128, y || 66, r || 26, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke(); };
const avHappyEye = (g, x, y) => { g.lineWidth = 7; g.beginPath(); g.arc(x, (y || 50) + 7, 11, 1.12 * Math.PI, 1.88 * Math.PI); g.stroke(); };
const avShutEye = (g, x, y) => { g.lineWidth = 7; g.beginPath(); g.arc(x, (y || 50) - 6, 11, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke(); };
/** an open mouth (a D, flat side up), teeth along the top; its path stays, to clip to */
function avOpen(g, r, y, teeth) {
  g.beginPath(); g.moveTo(128 - r, y); g.lineTo(128 + r, y); g.arc(128, y, r, 0, Math.PI); g.closePath(); g.fill();
  if (teeth) { g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(128 - r, y, r * 2, Math.max(5, r * 0.26)); g.restore(); }
}
function avStar(g, x, y, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  g.closePath();
  g.fillStyle = '#ffcc1f'; g.fill(); g.lineWidth = 3; g.strokeStyle = AV_INK; g.stroke();
  g.fillStyle = AV_INK; g.strokeStyle = AV_INK;
}
/* [id, name, draw(g)]: the ink's set before each (fill and stroke, round ends) */
const AV_FACES = [
  ['smile', 'Smile', g => { avEyes(g); avSmile(g); }],
  ['grin', 'Grin', g => { avEyes(g); avOpen(g, 28, 70, true); }],
  ['wink', 'Wink', g => { avEll(g, 104, 50, 9, 14); avHappyEye(g, 152); avSmile(g); }],
  ['happy', 'Happy', g => { avHappyEye(g, 104); avHappyEye(g, 152); avSmile(g, 30, 64); }],
  ['laugh', 'Laugh', g => {
    avHappyEye(g, 104); avHappyEye(g, 152); avOpen(g, 30, 70, false);
    g.save(); g.clip(); g.fillStyle = '#ff6f91'; avEll(g, 128, 102, 17, 12); g.restore();
  }],
  ['surprised', 'Surprised', g => {
    avEyes(g, 10, 15, 48); g.fillStyle = '#fff'; avEll(g, 107, 42, 3.5, 3.5); avEll(g, 155, 42, 3.5, 3.5); g.fillStyle = AV_INK;
    avEll(g, 128, 88, 9, 12);
  }],
  ['cool', 'Cool', g => { avEll(g, 104, 52, 10, 6); avEll(g, 152, 52, 10, 6); g.lineWidth = 7; g.beginPath(); g.moveTo(106, 80); g.quadraticCurveTo(130, 90, 152, 70); g.stroke(); }],
  ['angry', 'Angry', g => { avLine(g, [88, 28, 114, 40]); avLine(g, [168, 28, 142, 40]); avEyes(g, 8, 11, 54); g.lineWidth = 7; g.beginPath(); g.arc(128, 106, 24, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }],
  ['worried', 'Worried', g => {
    avLine(g, [90, 38, 114, 27], 6); avLine(g, [166, 38, 142, 27], 6); avEyes(g, 8, 12, 54);
    g.lineWidth = 6; g.beginPath(); g.moveTo(106, 90); g.quadraticCurveTo(117, 80, 128, 88); g.quadraticCurveTo(139, 96, 150, 86); g.stroke();
  }],
  ['sleepy', 'Sleepy', g => {
    avShutEye(g, 104, 54); avShutEye(g, 152, 54); avEll(g, 128, 84, 6, 7);
    g.font = '800 20px Montserrat, Arial, sans-serif'; g.fillText('z', 172, 36); g.font = '800 28px Montserrat, Arial, sans-serif'; g.fillText('Z', 184, 22);
  }],
  ['tongue', 'Tongue Out', g => { avEyes(g); avSmile(g); g.fillStyle = '#ff6f91'; avEll(g, 140, 92, 9, 11); g.lineWidth = 3; g.beginPath(); g.ellipse(140, 92, 9, 11, 0, 0, Math.PI * 2); g.stroke(); }],
  ['blush', 'Blush', g => { g.fillStyle = 'rgba(255,105,140,.55)'; avEll(g, 84, 72, 14, 8); avEll(g, 172, 72, 14, 8); g.fillStyle = AV_INK; avEyes(g); avSmile(g, 22, 68); }],
  ['stare', 'Stare', g => { avEll(g, 104, 52, 6, 6); avEll(g, 152, 52, 6, 6); avLine(g, [112, 84, 144, 84], 6); }],
  ['starry', 'Starstruck', g => { avStar(g, 104, 50, 16, 7); avStar(g, 152, 50, 16, 7); avOpen(g, 24, 72, true); }]
];
const AV_FACE_BY = Object.fromEntries(AV_FACES.map(f => [f[0], f]));

// ---------------------------------------------------------------- hats and glasses: simple shapes, on the head joint
/* The head (assets_data.js: R15_Head) is 0.6 across, its middle 0.31 above the head joint, its top at 0.61; it looks
   along -z. The eyes are AV_EY up (0.359), AV_EA round from the front either side; the face is 0.303 out. A piece: [shape, colour (or (x, y, z) => colour, by where on the
   shape), x, y, z, rx, ry, rz, sx, sy, sz]; turned x, then y, then z */
const AV_EY = AV_FACE_Y + (64 - 50) * AV_FACE_S;           // the eyes' middle, up (0.359)
const AV_EA = 24 * AV_FACE_S / AV_FACE_R;                  // how far round the head from the front each eye is (radians: 0.277)
/** a point d out from the head's middle, round to an eye: [x, z] (side 1: the drawing's left eye, +x; -1 its right) */
const avEye = (d, side) => [side * d * Math.sin(AV_EA), -d * Math.cos(AV_EA)];
const avSph = (r, t0, tl) => new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, t0 || 0, tl || Math.PI);
const avCyl = (r1, r2, h, seg, open, t0, tl) => new THREE.CylinderGeometry(r1, r2, h, seg || 24, 1, !!open, t0 || 0, tl || Math.PI * 2);
const avCone = (r, h, seg) => new THREE.ConeGeometry(r, h, seg || 20);
const avTorus = (R, t, rs, ts, arc) => new THREE.TorusGeometry(R, t, rs || 8, ts || 28, arc || Math.PI * 2);
const avBox = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** glasses' arms: round the head from where the lenses end (a0: that far round from the front, radians) to the ears */
const avArms = (c, a0) => { const arc = Math.PI / 2 - (a0 || 0.47); return [[avTorus(0.314, 0.009, 6, 18, arc), c, 0, AV_EY + 0.012, 0, Math.PI / 2, arc, 0], [avTorus(0.314, 0.009, 6, 18, arc), c, 0, AV_EY + 0.012, 0, Math.PI / 2, Math.PI, 0]]; };
/** a lens-shaped piece on each eye: [shape, colour, x, y, z, turned to face out] for side 1 and -1 (d: how far out) */
const avOnEyes = (shape, c, d, dy) => [1, -1].map(s => { const [x, z] = avEye(d, s); return [shape(), c, x, AV_EY + (dy || 0), z, 0, -s * AV_EA, 0]; });
/** a curved band round the face (a visor, 3D glasses' frame): radius r, height h, centred t round from the front (+: the +x side), w either side */
const avBand = (r, h, t, w) => avCyl(r, r, h, 30, true, Math.PI - t - w, 2 * w);
const AV_HATS = [
  ['cap', 'Red Cap', () => [[avSph(0.34, 0, Math.PI / 2), '#e84d4d', 0, 0.43, 0, 0, 0, 0, 1, 0.75, 1], [avCyl(0.22, 0.22, 0.025, 28), '#c93a3a', 0, 0.44, -0.3, -0.1, 0, 0, 1, 1, 0.8], [avSph(0.035), '#c93a3a', 0, 0.69, 0]]],      // (above the eyes: AV_EY)
  ['beanie', 'Beanie', () => [[avSph(0.335, 0, Math.PI / 2), '#3d7be8', 0, 0.45, 0, 0, 0, 0, 1, 0.93, 1], [avCyl(0.342, 0.342, 0.11, 30), '#2a5bbf', 0, 0.475, 0], [avSph(0.078), '#f4f5f7', 0, 0.79, 0]]],
  ['tophat', 'Top Hat', () => [[avCyl(0.46, 0.46, 0.03, 34), '#1f2128', 0, 0.55, 0], [avCyl(0.3, 0.31, 0.42, 30), '#1f2128', 0, 0.76, 0], [avCyl(0.316, 0.316, 0.08, 30), '#c0263b', 0, 0.6, 0]]],
  ['crown', 'Crown', () => {
    const out = [[avCyl(0.3, 0.31, 0.16, 30), '#f2c230', 0, 0.62, 0], [avSph(0.28, 0, Math.PI / 2), '#9c1730', 0, 0.68, 0, 0, 0, 0, 1, 0.7, 1],
      [avSph(0.038), '#e8253e', 0, 0.62, -0.31], [avSph(0.03), '#2f7bff', 0.22, 0.62, -0.22], [avSph(0.03), '#2f7bff', -0.22, 0.62, -0.22]];
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + Math.PI / 6, x = Math.sin(a) * 0.29, z = -Math.cos(a) * 0.29;
      out.push([avCone(0.055, 0.16, 10), '#f2c230', x, 0.78, z], [avSph(0.026), '#ffe58a', x, 0.875, z]);
    }
    return out;
  }],
  ['cowboy', 'Cowboy Hat', () => [[avCyl(0.54, 0.54, 0.03, 36), '#8a5a33', 0, 0.52, 0, 0, 0, 0, 1, 1, 0.9], [avCyl(0.27, 0.31, 0.3, 30), '#8a5a33', 0, 0.67, 0],
    [avCyl(0.313, 0.313, 0.05, 30), '#3b2a1c', 0, 0.56, 0], [avSph(0.27, 0, Math.PI / 2), '#7a4e2b', 0, 0.82, 0, 0, 0, 0, 1, 0.25, 1]]],
  ['party', 'Party Hat', () => [[avCone(0.2, 0.5, 28), (x, y) => (Math.floor((y + 0.25) / 0.1) % 2 ? '#ff5fa2' : '#4dd4ff'), 0, 0.84, 0, 0, 0, 0.12],
    [avSph(0.06), '#ffd23f', -0.03, 1.1, 0]]],
  ['headphones', 'Headphones', () => [[avTorus(0.335, 0.03, 8, 30, Math.PI), '#2b2f3a', 0, 0.33, 0], [avCyl(0.11, 0.11, 0.08, 22), '#e84d4d', 0.33, 0.33, 0, 0, 0, Math.PI / 2],
    [avCyl(0.11, 0.11, 0.08, 22), '#e84d4d', -0.33, 0.33, 0, 0, 0, Math.PI / 2], [avCyl(0.08, 0.08, 0.02, 22), '#2b2f3a', 0.378, 0.33, 0, 0, 0, Math.PI / 2],
    [avCyl(0.08, 0.08, 0.02, 22), '#2b2f3a', -0.378, 0.33, 0, 0, 0, Math.PI / 2]]],
  ['halo', 'Halo', () => [[avTorus(0.22, 0.032, 10, 36), '#ffe066', 0, 0.86, 0, Math.PI / 2, 0, 0]]],
  ['wizard', 'Wizard Hat', () => [[avCyl(0.47, 0.47, 0.03, 34), '#5b3fb5', 0, 0.53, 0], [avCone(0.29, 0.72, 30), '#5b3fb5', 0, 0.92, 0, 0, 0, -0.06],      // (its tilted base stays inside the band)
    [avCyl(0.318, 0.318, 0.08, 30), '#f2c230', 0, 0.575, 0], [avSph(0.032), '#ffe066', -0.021, 0.761, -0.221], [avSph(0.024), '#ffe066', 0.107, 0.934, -0.102], [avSph(0.02), '#ffe066', -0.047, 1.063, -0.081]]],
  ['bunny', 'Bunny Ears', () => [[avSph(0.075), '#f4f5f7', 0.12, 0.86, 0.02, 0, 0, -0.15, 1, 3.4, 0.5], [avSph(0.075), '#f4f5f7', -0.12, 0.86, 0.02, 0, 0, 0.15, 1, 3.4, 0.5],
    [avSph(0.05), '#ffb6c9', 0.123, 0.85, -0.012, 0, 0, -0.15, 1, 3.6, 0.35], [avSph(0.05), '#ffb6c9', -0.123, 0.85, -0.012, 0, 0, 0.15, 1, 3.6, 0.35],
    [avTorus(0.31, 0.02, 6, 30, Math.PI), '#f4f5f7', 0, 0.31, 0.04]]],
  ['horns', 'Devil Horns', () => [[avCone(0.06, 0.22, 14), '#d63b3b', 0.18, 0.7, -0.05, 0, 0, -0.45], [avCone(0.06, 0.22, 14), '#d63b3b', -0.18, 0.7, -0.05, 0, 0, 0.45]]],
  ['chef', 'Chef Hat', () => [[avCyl(0.315, 0.315, 0.16, 30), '#f7f7f7', 0, 0.6, 0], [avSph(0.17), '#f7f7f7', 0, 0.84, 0], [avSph(0.15), '#f2f2f2', 0.16, 0.77, 0],
    [avSph(0.15), '#f2f2f2', -0.16, 0.77, 0], [avSph(0.15), '#f2f2f2', 0, 0.77, 0.16], [avSph(0.15), '#f2f2f2', 0, 0.77, -0.16]]]
];
const AV_GLASSES = [
  ['round', 'Round Glasses', () => avOnEyes(() => avTorus(0.062, 0.011, 8, 28), '#2b2f3a', 0.323)
    .concat([[avBox(0.06, 0.011, 0.011), '#2b2f3a', 0, AV_EY + 0.014, -0.327]], avArms('#2b2f3a', 0.47))],
  ['shades', 'Shades', () => avOnEyes(() => avBox(0.124, 0.096, 0.016), '#15171c', 0.322)
    .concat([[avBox(0.05, 0.016, 0.012), '#15171c', 0, AV_EY + 0.026, -0.326]], avArms('#15171c', 0.47))],
  ['visor', 'Visor', () => [[avBand(0.33, 0.12, 0, 0.88), '#38d8ff', 0, AV_EY + 0.004, 0], [avBand(0.334, 0.018, 0, 0.9), '#e8edf5', 0, AV_EY + 0.066, 0]]],
  ['monocle', 'Monocle', () => { const [x, z] = avEye(0.323, -1);
    return [[avTorus(0.064, 0.011, 8, 28), '#f2c230', x, AV_EY, z, 0, AV_EA, 0], [avCyl(0.005, 0.005, 0.17, 6), '#f2c230', -0.132, AV_EY - 0.14, -0.285]]; }],
  ['3d', '3D Glasses', () => [[avBand(0.322, 0.112, 0, 0.5), '#f4f5f7', 0, AV_EY, 0], [avBand(0.3245, 0.08, AV_EA, 0.17), '#3bd4ff', 0, AV_EY, 0],
    [avBand(0.3245, 0.08, -AV_EA, 0.17), '#ff3b3b', 0, AV_EY, 0]].concat(avArms('#f4f5f7', 0.5))],
  ['eyepatch', 'Eye Patch', () => { const [x, z] = avEye(0.31, 1);
    return [[avCyl(0.062, 0.062, 0.012, 22), '#15171c', x, AV_EY, z, Math.PI / 2, -AV_EA, 0, 1, 1, 1.15], [avTorus(0.312, 0.008, 4, 44), '#15171c', 0, AV_EY + 0.03, 0, Math.PI / 2, 0, -0.22]]; }]
];
const AV_HAT_BY = Object.fromEntries(AV_HATS.map(h => [h[0], h]));
const AV_GLASSES_BY = Object.fromEntries(AV_GLASSES.map(h => [h[0], h]));

const Avatar = {
  faceTexs: {}, geos: {},
  /** a look from a save (Settings.data) or anything with the fields: every field, each one there is */
  of(d) {
    d = d || {};
    const o = {};
    for (const k of AV_FIELDS) o[k] = d[k] !== undefined && d[k] !== null ? d[k] : AV_DEF[k];
    return this.clean(o);
  },
  /** only what there is: colours as #rrggbb, a face, hat and glasses this file has ('' for none) */
  clean(c) {
    c = c && typeof c === 'object' ? c : {};
    return { skin: AV_HEX.test(c.skin) ? c.skin : AV_DEF.skin, shirt: AV_HEX.test(c.shirt) ? c.shirt : AV_DEF.shirt, pants: AV_HEX.test(c.pants) ? c.pants : AV_DEF.pants,
      face: AV_FACE_BY[c.face] ? c.face : AV_DEF.face, hat: AV_HAT_BY[c.hat] ? c.hat : '', glasses: AV_GLASSES_BY[c.glasses] ? c.glasses : '' };
  },
  /** one string per look (a picture's cache key). AV_DRAW: how the pictures are drawn; a new one draws everyone's again (and
      sends the website's again: social.js sendPic), as after the face stopped being squished (2026-12-17) */
  key(c) { c = c || {}; return AV_DRAW + '|' + [c.skin, c.shirt, c.pants, c.face || AV_DEF.face, c.hat || '', c.glasses || ''].join(); },
  same(a, b) { return this.key(this.clean(a)) === this.key(this.clean(b)); },
  /** a face's drawing, on a 2D canvas (g: 256 x 128) */
  drawFace(g, id) {
    const f = AV_FACE_BY[id] || AV_FACE_BY.smile;
    g.save();
    g.fillStyle = AV_INK; g.strokeStyle = AV_INK; g.lineCap = 'round'; g.lineJoin = 'round';
    f[2](g);
    g.restore();
  },
  faceTex(id) {
    if (!AV_FACE_BY[id]) id = 'smile';
    if (this.faceTexs[id]) return this.faceTexs[id];
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 512; c.height = 256;                   // (the 256 x 128 drawing, twice as sharp)
    g.scale(2, 2);
    this.drawFace(g, id);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return (this.faceTexs[id] = t);
  },
  /** the face's strip round the head (assets.js makeRig: on the Head joint, at AV_FACE_Y): the drawing's pixels square on it */
  faceGeo() { const w = 256 * AV_FACE_S / AV_FACE_R; return new THREE.CylinderGeometry(AV_FACE_R, AV_FACE_R, 128 * AV_FACE_S, 48, 1, true, Math.PI - w / 2, w); },
  /** a hat's or glasses' shape: its pieces in one geometry, coloured by its vertices (one draw call each) */
  geo(kind, id) {
    const k = kind + ':' + id;
    if (this.geos[k]) return this.geos[k];
    const it = (kind === 'hat' ? AV_HAT_BY : AV_GLASSES_BY)[id];
    if (!it) return null;
    const pos = [], nor = [], col = [], c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'ZYX'),
      s = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
    for (const [shape, colour, x, y, z, rx, ry, rz, sx, sy, sz] of it[2]()) {
      const g = shape.index ? shape.toNonIndexed() : shape;
      const P = g.attributes.position;
      const cols = [];
      for (let i = 0; i < P.count; i++) {
        c.set(typeof colour === 'function' ? colour(P.getX(i), P.getY(i), P.getZ(i)) : colour);
        cols.push(c.r, c.g, c.b);
      }
      m.compose(p.set(x || 0, y || 0, z || 0), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0, 'ZYX')), s.set(sx || 1, sy || 1, sz || 1));
      g.applyMatrix4(m);
      const N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        pos.push(P.getX(i), P.getY(i), P.getZ(i));
        v.set(N.getX(i), N.getY(i), N.getZ(i)).normalize(); nor.push(v.x, v.y, v.z);
      }
      col.push(...cols);
      if (g !== shape) g.dispose();
      shape.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return (this.geos[k] = geo);
  },
  mat() { return this.accMat || (this.accMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 })); },
  /** a rig in this look: its face drawn, its hat and glasses on its head (nothing done when they're on already) */
  dress(rig, c) {
    if (!rig || !rig.joints || !rig.joints.Head) return;
    c = c || {};
    const face = AV_FACE_BY[c.face] ? c.face : 'smile', hat = AV_HAT_BY[c.hat] ? c.hat : '', gl = AV_GLASSES_BY[c.glasses] ? c.glasses : '';
    const k = face + '|' + hat + '|' + gl;
    if (rig.worn === k) return;
    rig.worn = k;
    if (rig.face) { rig.face.material.map = this.faceTex(face); rig.face.material.needsUpdate = true; }
    for (const m of rig.acc || []) m.parent && m.parent.remove(m);
    rig.acc = [];
    const cast = !!(rig.skin && rig.skin.castShadow), recv = !!(rig.skin && rig.skin.receiveShadow);
    for (const [kind, id] of [['hat', hat], ['glasses', gl]]) {
      if (!id) continue;
      const mesh = new THREE.Mesh(this.geo(kind, id), this.mat());
      mesh.name = 'acc_' + kind;
      mesh.castShadow = cast; mesh.receiveShadow = recv;
      rig.joints.Head.add(mesh);
      rig.acc.push(mesh);
    }
  },
  /** what's in a look, in words (View Avatar) */
  names(c) {
    c = this.clean(c);
    return { face: AV_FACE_BY[c.face][1], hat: c.hat ? AV_HAT_BY[c.hat][1] : '', glasses: c.glasses ? AV_GLASSES_BY[c.glasses][1] : '' };
  }
};
