/* =====================================================================
   bow.js — the Bow bends as it's drawn (their ask, 2026-12-14: "make bow
   flexible with bones and mesh and the string also").
   The clips (blender/anim_new_weapons.py) move the arrow and the hand back
   with the draw, and say how far it's drawn on the pin joint, which the
   Bow has no part on (VM_Pin, GunPin: moved back by the draw). From that,
   each Bow's own copy of its mesh is bent here: the limbs curl back toward
   you from where they leave the riser (a steady curve along each limb,
   their tips turning in), as much as keeps the string its own length, and
   the string runs from each bent tip to the nock, wherever the nock is.
   The riser and grip stay as they are. Done on the CPU only when the draw
   changes (a few thousand points).
   ===================================================================== */
'use strict';

const BOW_TABLE_N = 20;        // the bend worked out at this many draws, in between interpolated

const Bow = {
  info: null,

  /** from the model, once: where the limbs leave the riser and how long they are, the string's ends and
      its nock, how far the string draws, and for each draw how far the limbs' tips turn (radians) for
      the string to keep its length */
  prep() {
    if (this.info) return this.info;
    const pts = Assets.points('bow');
    // (the bow's middle: halfway between its tips. It's on the arrow's line since 2026-12-14 (their call: the arrow
    // through the middle of the bow), above the hand at the origin)
    const cy = (pts.tipT.y + pts.tipB.y) / 2, y0 = pts.bone0.y - cy, L = pts.bone6.y - pts.bone0.y;
    const info = { cy, y0, L, nock: pts.nock, tipT: pts.tipT, tipB: pts.tipB, D: pts.draw.length(), table: [] };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
    const len0 = info.tipT.distanceTo(info.nock) + info.tipB.distanceTo(info.nock);
    for (let i = 0; i <= BOW_TABLE_N; i++) {
      n.copy(info.nock); n.z += i / BOW_TABLE_N * info.D;
      let lo = 0, hi = 1.5;
      for (let k = 0; k < 32; k++) {
        const th = (lo + hi) / 2;
        this.bend(info, info.tipT, th, a); this.bend(info, info.tipB, th, b);
        if (a.distanceTo(n) + b.distanceTo(n) > len0) lo = th; else hi = th;
      }
      info.table.push((lo + hi) / 2);
    }
    return (this.info = info);
  },

  /** a point of the bow (its own frame: +y up the upper limb, +z back toward you) with the limbs bent
      so their tips have turned `th`: each limb curves evenly along its length, about a line across it at
      the root; past the root, by how far up the limb it is (from the bow's middle, cy). (n, nOut: a normal,
      turned with it) */
  bend(info, v, th, out, n, nOut) {
    const dy = v.y - info.cy, s = dy < 0 ? -1 : 1, h = Math.abs(dy) - info.y0;
    if (h <= 0 || th <= 0) { out.copy(v); if (nOut) nOut.copy(n); return out; }
    const k = th / info.L, t = k * h, st = Math.sin(t), ct = Math.cos(t);
    out.set(v.x, info.cy + s * (info.y0 + st / k - v.z * st), (1 - ct) / k + v.z * ct);
    if (nOut) nOut.set(n.x, n.y * ct - s * n.z * st, s * n.y * st + n.z * ct);
    return out;
  },

  /** a Bow just put on a rig (attachWeapon): its own copies of the bow's and the string's mesh to bend */
  setup(att) {
    const B = att && att.parts.body;
    if (!B || !B.geometry) return;
    this.prep();
    const S = att.parts.string;
    const rest = { body: B.geometry, string: S ? S.geometry : null };
    B.geometry = rest.body.clone();
    if (S) S.geometry = rest.string.clone();
    att.bow = { body: B, string: S, rest, draw: 0 };
  },
  /** a Bow's parts (Assets.weaponParts) at full draw, for its pictures (their ask, 2026-12-14: "the bow icon
      should show the draw bow (dont show hands)"): the limbs bent, the string pulled back to the nock and the
      arrow drawn back with it, on their own copies of the meshes. -> what to release() once it's been shot */
  drawn(parts) {
    const att = { parts };
    this.setup(att);
    if (!att.bow) return null;
    const D = this.info.D;
    this.pose(att, { position: new THREE.Vector3(0, 0, D) });
    if (parts.mag) parts.mag.position.z += D;          // (the arrow, back with the string: +z is back toward you)
    return att;
  },
  /** (put away: its copies go) */
  release(att) {
    const b = att && att.bow;
    if (!b) return;
    b.body.geometry.dispose();
    if (b.string) b.string.geometry.dispose();
    att.bow = null;
  },

  /** bent to how far the clip has drawn it: pin, the rig's pin joint (VM_Pin, GunPin) */
  pose(att, pin) {
    const b = att && att.bow, I = this.info;
    if (!b || !pin) return;
    const d = clamp(pin.position.length() / I.D, 0, 1);
    const f = d * BOW_TABLE_N, i = Math.min(BOW_TABLE_N - 1, Math.floor(f)), th = I.table[i] + (I.table[i + 1] - I.table[i]) * (f - i);
    if (Math.abs(d - b.draw) < 0.002) return;
    b.draw = d;
    const v = _bw1, n = _bw2, o = _bw3, no = _bw4;
    // the limbs
    const g = b.body.geometry, RP = b.rest.body.attributes.position.array, RN = b.rest.body.attributes.normal.array;
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let j = 0; j < RP.length; j += 3) {
      v.set(RP[j], RP[j + 1], RP[j + 2]);
      n.set(RN[j], RN[j + 1], RN[j + 2]);
      this.bend(I, v, th, o, n, no);
      P[j] = o.x; P[j + 1] = o.y; P[j + 2] = o.z;
      N[j] = no.x; N[j + 1] = no.y; N[j + 2] = no.z;
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    // the string: from each bent tip to the nock, drawn back by d (its thickness carried along as it was).
    // Were the nock off the string's line (the arrow once lay on the bow's left side; it's in the middle since
    // 2026-12-14), drawn, the string would go over to it (w)
    if (b.string) {
      const tT = this.bend(I, I.tipT, th, _bw5), tB = this.bend(I, I.tipB, th, _bw6);
      const nk = _bw7.copy(I.nock); nk.z += d * I.D;
      const w = Math.min(1, d * 8), side = I.nock.x - I.tipT.x;
      const SP = b.string.geometry.attributes.position, A = SP.array, R = b.rest.string.attributes.position.array;
      for (let j = 0; j < R.length; j += 3) {
        const up = R[j + 1] >= I.nock.y, tip0 = up ? I.tipT : I.tipB, tip1 = up ? tT : tB;
        const u = (R[j + 1] - I.nock.y) / (tip0.y - I.nock.y);
        // (the rest string's line at that height; what's off it is the string's thickness)
        const ox = R[j] - (I.nock.x + (tip0.x - I.nock.x) * u), oy = R[j + 1] - (I.nock.y + (tip0.y - I.nock.y) * u), oz = R[j + 2] - (I.nock.z + (tip0.z - I.nock.z) * u);
        A[j] = nk.x + (tip1.x - nk.x) * u + ox + w * (1 - u) * side;
        A[j + 1] = nk.y + (tip1.y - nk.y) * u + oy;
        A[j + 2] = nk.z + (tip1.z - nk.z) * u + oz;
      }
      SP.needsUpdate = true;
      b.string.geometry.computeBoundingSphere();
    }
    g.computeBoundingSphere();
  }
};
const _bw1 = new THREE.Vector3(), _bw2 = new THREE.Vector3(), _bw3 = new THREE.Vector3(), _bw4 = new THREE.Vector3();
const _bw5 = new THREE.Vector3(), _bw6 = new THREE.Vector3(), _bw7 = new THREE.Vector3();
