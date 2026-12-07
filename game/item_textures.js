/* =====================================================================
   item_textures.js — painted textures for the knife and the flashbang.
   The build (blender/item_models.py) unwraps both models into named
   rectangles of a 1024 px atlas and ships that layout as data.itemTex;
   this paints those rectangles once, at load: a colour map, and a
   half-size roughness map (grey = how rough).
   ===================================================================== */
'use strict';

const ItemTex = {
  mats: {},

  /** the material for one painted atlas ('knife', 'flash'); null if the assets don't have it */
  material(id) {
    if (id in this.mats) return this.mats[id];
    const spec = Assets.data.itemTex && Assets.data.itemTex[id];
    if (!spec || !this.paint[id]) return (this.mats[id] = null);
    const [W, H] = spec.size;
    const col = this.canvas(W, H), rough = this.canvas(W / 2, H / 2);
    const g = col.getContext('2d'), r = rough.getContext('2d');
    r.scale(0.5, 0.5);                       // the roughness map is painted in the same pixels, at half size
    const R = {};
    for (const k in spec.regions) R[k] = this.region(spec.regions[k], spec.wrap);
    this.paint[id](g, r, R, this.rng(id === 'knife' ? 11 : 23));
    const map = new THREE.CanvasTexture(col), roughnessMap = new THREE.CanvasTexture(rough);
    map.encoding = THREE.sRGBEncoding;
    for (const t of [map, roughnessMap]) { t.flipY = false; t.anisotropy = 4; }
    return (this.mats[id] = new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0.25 }));
  },

  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },

  /** a small seeded random, so the textures come out the same every time */
  rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  /** a region: its rectangle, and X / Y from the model units of its projection (box: a0..a1
      across, b1 at the top down to b0); a wrapped region goes round once every `turn` px */
  region(d, wrap) {
    const [x, y, w, h] = d.rect, [a0, a1, b0, b1] = d.box;
    const turn = d.wrapped ? w / (1 + wrap) : w;
    return { x, y, w, h, turn, sx: turn / (a1 - a0), sy: h / (b1 - b0),
      X: a => x + (a - a0) / (a1 - a0) * turn, Y: b => y + (b1 - b) / (b1 - b0) * h };
  },

  // ---------------------------------------------------------------- brushes
  fill(c, R, style) { c.fillStyle = style; c.fillRect(R.x, R.y, R.w, R.h); },
  grey(v) { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; },
  clip(c, R, fn) { c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip(); fn(); c.restore(); },
  line(c, x, y, a, len) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke(); },
  /** soft round blotches (paint mottling, handling marks) */
  blotches(c, R, n, rnd, rMin, rMax, light, dark) {
    for (let i = 0; i < n; i++) {
      const x = R.x + rnd() * R.w, y = R.y + rnd() * R.h, rad = rMin + rnd() * (rMax - rMin);
      const gr = c.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, rnd() < 0.5 ? light : dark);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  },
  /** short scratches through the finish, packed towards the top and bottom borders of R */
  edgeWear(c, R, n, rnd, depth, style) {
    for (let i = 0; i < n; i++) {
      const d = Math.pow(rnd(), 2.4) * depth, top = rnd() < 0.5;
      c.strokeStyle = style(rnd); c.lineWidth = 0.8 + rnd() * 1.4;
      this.line(c, R.x + rnd() * R.w, top ? R.y + d : R.y + R.h - d, (rnd() - 0.5) * 0.9, 2 + rnd() * 9);
    }
  },
  capsule(c, x0, x1, yc, hh) {
    c.beginPath(); c.moveTo(x0 + hh, yc - hh); c.lineTo(x1 - hh, yc - hh);
    c.arc(x1 - hh, yc, hh, -Math.PI / 2, Math.PI / 2); c.lineTo(x0 + hh, yc + hh);
    c.arc(x0 + hh, yc, hh, Math.PI / 2, Math.PI * 1.5); c.closePath();
  },

  paint: {
    knife(g, r, R, rnd) {
      const T = ItemTex;
      // flats and spine: a dark stonewashed coating with a fuller
      const F = R.blade_flat;
      T.fill(g, F, '#2b2d30'); T.fill(r, F, T.grey(0.62));
      T.clip(g, F, () => {
        for (let i = 0; i < 3400; i++) {               // stonewash: tumbled scuffs every way
          g.strokeStyle = rnd() < 0.55 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.16)';
          g.lineWidth = 0.7 + rnd() * 1.1;
          T.line(g, F.x + rnd() * F.w, F.y + rnd() * F.h, rnd() * Math.PI, 2 + rnd() * 8);
        }
        // fuller: a shallow groove, its upper wall in shade and its lower lip catching light
        const x0 = F.X(0.175), x1 = F.X(0.345), yc = F.Y(0.017), hh = 0.0055 * F.sy;
        const gr = g.createLinearGradient(0, yc - hh, 0, yc + hh);
        gr.addColorStop(0, '#121315'); gr.addColorStop(0.55, '#26282b'); gr.addColorStop(1, '#46494e');
        T.capsule(g, x0, x1, yc, hh); g.fillStyle = gr; g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x0 + hh, yc + hh + 1); g.lineTo(x1 - hh, yc + hh + 1); g.stroke();
        // coating rubbed through along the spine
        for (let i = 0; i < 160; i++) {
          g.strokeStyle = `rgba(150,156,163,${0.15 + rnd() * 0.3})`; g.lineWidth = 0.8 + rnd();
          T.line(g, F.X(0.13 + rnd() * 0.26), F.Y(0.04) + Math.pow(rnd(), 2) * 14, (rnd() - 0.5) * 0.3, 3 + rnd() * 14);
        }
        // maker's mark by the guard: a ringed diamond (same both ways round, as the far side
        // shows it mirrored)
        const mx = F.X(0.152), my = F.Y(0.019), mr = 0.0075 * F.sx;
        g.strokeStyle = 'rgba(200,206,214,0.42)'; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(mx, my - mr * 0.6); g.lineTo(mx + mr * 0.45, my); g.lineTo(mx, my + mr * 0.6);
        g.lineTo(mx - mr * 0.45, my); g.closePath(); g.stroke();
      });
      // bevels: bright steel, ground lengthwise
      const B = R.blade_bevel;
      T.fill(g, B, '#a8aeb5'); T.fill(r, B, T.grey(0.22));
      T.clip(g, B, () => {
        for (let i = 0; i < 1700; i++) {
          g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(64,70,78,0.2)';
          g.lineWidth = 0.6 + rnd() * 0.9;
          T.line(g, B.x - 60 + rnd() * (B.w + 60), B.y + rnd() * B.h, (rnd() - 0.5) * 0.01, 50 + rnd() * 230);
        }
      });
      // grip: black rubber, a diamond pattern between plain ends
      const G = R.grip;
      T.fill(g, G, '#1f2124'); T.fill(r, G, T.grey(0.88));
      T.clip(g, G, () => {
        const y0 = G.y + G.h * 0.07, y1 = G.y + G.h * 0.93;
        g.save(); g.beginPath(); g.rect(G.x, y0, G.w, y1 - y0); g.clip();
        // two sets of 45-degree grooves 16 px apart: a turn is 480 px, so the pattern wraps
        for (const [lw, style, dy] of [[3.4, '#111214', 0], [1.1, '#393c41', 1.8]]) {
          g.lineWidth = lw; g.strokeStyle = style;
          for (let k = -40; k <= 40; k++) {
            const x = G.x + k * 16;
            g.beginPath(); g.moveTo(x, G.y + dy); g.lineTo(x + G.h, G.y + G.h + dy); g.stroke();
            g.beginPath(); g.moveTo(x, G.y + G.h + dy); g.lineTo(x + G.h, G.y + dy); g.stroke();
          }
        }
        g.restore();
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.fillRect(G.x, y0 - 2, G.w, 3); g.fillRect(G.x, y1 - 1, G.w, 3);
        T.blotches(g, G, 70, rnd, 20, 70, 'rgba(255,255,255,0.035)', 'rgba(0,0,0,0.06)');   // handling polish
      });
      // guard and pommel: brushed dark steel
      const M = R.metal;
      T.fill(g, M, '#3b3e43'); T.fill(r, M, T.grey(0.4));
      T.clip(g, M, () => {
        for (let i = 0; i < 900; i++) {
          g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.13)';
          g.lineWidth = 0.7 + rnd();
          T.line(g, M.x - 40 + rnd() * (M.w + 40), M.y + rnd() * M.h, (rnd() - 0.5) * 0.02, 20 + rnd() * 120);
        }
        for (let i = 0; i < 45; i++) {
          g.strokeStyle = `rgba(190,196,204,${0.2 + rnd() * 0.3})`; g.lineWidth = 1;
          T.line(g, M.x + rnd() * M.w, M.y + rnd() * M.h, rnd() * Math.PI * 2, 6 + rnd() * 26);
        }
      });
    },

    flash(g, r, R, rnd) {
      const T = ItemTex, B = R.body;
      // can: olive paint, mottled
      T.fill(g, B, '#4a5135'); T.fill(r, B, T.grey(0.72));
      T.clip(g, B, () => {
        T.blotches(g, B, 320, rnd, 10, 48, 'rgba(255,250,220,0.05)', 'rgba(0,0,0,0.07)');
        // label band round the middle, the name on both sides of the can (the seam is under
        // the lever, at the region's left / right edge)
        const yt = B.Y(0.09), yb = B.Y(0.01), cy = (yt + yb) / 2;
        g.fillStyle = '#c2ae63'; g.fillRect(B.x, yt, B.w, yb - yt);
        r.fillStyle = T.grey(0.6); r.fillRect(B.x, yt, B.w, yb - yt);
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(B.x, yt, B.w, 4); g.fillRect(B.x, yb - 4, B.w, 4);
        g.fillStyle = '#1b1c13'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (const f of [0.25, 0.75]) {
          const cx = B.x + f * B.turn;
          if ('letterSpacing' in g) g.letterSpacing = '5px';
          g.font = '900 78px "Arial Black", Arial, sans-serif';
          g.fillText('FLASH', cx, cy + 3);
          if ('letterSpacing' in g) g.letterSpacing = '2px';
          g.font = 'bold 21px Arial, sans-serif';
          g.fillText('STUN GRENADE', cx, yt + 27);
          g.fillText('1 BANG  ·  1.5 S', cx, yb - 25);
        }
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        // print rubbed thin in places
        for (let i = 0; i < 120; i++) {
          g.fillStyle = `rgba(194,174,99,${0.25 + rnd() * 0.4})`;
          g.beginPath(); g.ellipse(B.x + rnd() * B.w, yt + rnd() * (yb - yt), 2 + rnd() * 9, 1 + rnd() * 4, 0, 0, Math.PI * 2); g.fill();
        }
        // vent holes: two rows round the can, leaving out the two places under the lever;
        // grime streaks run down from some of them
        for (const z of [0.128, -0.04]) {
          for (let k = 1; k < 11; k++) {
            const x = B.x + (k + 0.5) / 12 * B.turn, y = B.Y(z);
            if (rnd() < 0.6) {
              const s = g.createLinearGradient(0, y, 0, y + 30 + rnd() * 60);
              s.addColorStop(0, 'rgba(18,18,10,0.22)'); s.addColorStop(1, 'rgba(18,18,10,0)');
              g.fillStyle = s; g.fillRect(x - 6 - rnd() * 6, y, 10 + rnd() * 8, 90);
            }
            T.hole(g, r, x, y, 0.0085 * B.sx, 0.0085 * B.sy);
          }
        }
        T.edgeWear(g, B, 560, rnd, 38, q => `rgba(150,154,146,${0.25 + q() * 0.45})`);
      });
      // bottom: the same paint, a stamped ring and a dimple, worn round the rim
      const Bo = R.bottom, ox = Bo.X(0), oy = Bo.Y(0);
      T.fill(g, Bo, '#454b31'); T.fill(r, Bo, T.grey(0.75));
      T.clip(g, Bo, () => {
        T.blotches(g, Bo, 60, rnd, 10, 40, 'rgba(255,250,220,0.05)', 'rgba(0,0,0,0.07)');
        g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.beginPath(); g.arc(ox, oy, 0.04 * Bo.sx, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.12)';
        g.beginPath(); g.arc(ox, oy, 0.04 * Bo.sx + 3, 0, Math.PI * 2); g.stroke();
        const d = g.createRadialGradient(ox - 4, oy - 4, 0, ox, oy, 0.009 * Bo.sx);
        d.addColorStop(0, '#2a2e1d'); d.addColorStop(1, 'rgba(42,46,29,0)');
        g.fillStyle = d; g.beginPath(); g.arc(ox, oy, 0.009 * Bo.sx, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 220; i++) {
          const a = rnd() * Math.PI * 2, rr = (0.06 + rnd() * 0.009) * Bo.sx;
          g.strokeStyle = `rgba(150,154,146,${0.2 + rnd() * 0.4})`; g.lineWidth = 1 + rnd();
          T.line(g, ox + Math.cos(a) * rr, oy + Math.sin(a) * rr, a + Math.PI / 2, 2 + rnd() * 8);
        }
      });
      // shoulder: the paint again, scuffed
      const Tp = R.top;
      T.fill(g, Tp, '#4a5135'); T.fill(r, Tp, T.grey(0.72));
      T.clip(g, Tp, () => {
        T.blotches(g, Tp, 60, rnd, 10, 40, 'rgba(255,250,220,0.05)', 'rgba(0,0,0,0.07)');
        for (let i = 0; i < 140; i++) {
          g.strokeStyle = `rgba(150,154,146,${0.15 + rnd() * 0.35})`; g.lineWidth = 0.8 + rnd();
          T.line(g, Tp.x + rnd() * Tp.w, Tp.y + rnd() * Tp.h, rnd() * Math.PI * 2, 2 + rnd() * 7);
        }
      });
      // lever: painted steel, bare along its edges (the region's borders are the faces' edges)
      const L = R.lever;
      T.fill(g, L, '#50573a'); T.fill(r, L, T.grey(0.6));
      T.clip(g, L, () => {
        T.edgeWear(g, L, 260, rnd, 22, q => `rgba(160,164,156,${0.3 + q() * 0.4})`);
        g.save(); g.translate(L.x + L.w / 2, L.y + L.h / 2); g.rotate(Math.PI / 2); g.translate(-(L.x + L.w / 2), -(L.y + L.h / 2));
        T.edgeWear(g, L, 260, rnd, 22, q => `rgba(160,164,156,${0.3 + q() * 0.4})`);
        g.restore();
      });
      // fuze, pin and ring: zinc-plated steel, grimy, scratched
      const M = R.metal;
      T.fill(g, M, '#8b8f92'); T.fill(r, M, T.grey(0.38));
      T.clip(g, M, () => {
        T.blotches(g, M, 50, rnd, 8, 30, 'rgba(255,255,255,0.08)', 'rgba(40,38,30,0.18)');
        for (let i = 0; i < 120; i++) {
          g.strokeStyle = rnd() < 0.6 ? `rgba(220,224,228,${0.2 + rnd() * 0.3})` : 'rgba(40,40,36,0.25)';
          g.lineWidth = 0.8 + rnd() * 0.8;
          T.line(g, M.x + rnd() * M.w, M.y + rnd() * M.h, rnd() * Math.PI * 2, 3 + rnd() * 16);
        }
      });
    },
  },

  /** a vent hole: a shadow in the paint, a worn steel lip lit along its bottom, dark inside */
  hole(g, r, x, y, rx, ry) {
    const disc = (k, style) => { g.beginPath(); g.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2); g.fillStyle = style; g.fill(); };
    disc(1.5, 'rgba(0,0,0,0.22)');
    disc(1.22, '#86897b');
    const gr = g.createRadialGradient(x, y - ry * 0.3, 0, x, y, rx);
    gr.addColorStop(0, '#020202'); gr.addColorStop(0.7, '#0c0d0a'); gr.addColorStop(1, '#25271f');
    disc(1, gr);
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(x, y, rx * 1.12, ry * 1.12, 0, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    r.beginPath(); r.ellipse(x, y, rx * 1.22, ry * 1.22, 0, 0, Math.PI * 2); r.fillStyle = this.grey(0.4); r.fill();
    r.beginPath(); r.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); r.fillStyle = this.grey(0.95); r.fill();
  },
};
