/* =====================================================================
   matlib.js — the maps' materials (their ask, 2026-12-17: "make the
   material not just like a plain material with textures", "add more
   materials", "add roblox rivals arena texture"). Roblox Studio's list of
   materials, each drawn here when a map first uses it: a picture the
   part's colour tints (as Roblox's are), the bumps of its surface (a
   normal map: bricks stand out of their mortar, planks have seams, a
   cobble is round), how shiny it is and how much of the sky it shows.
   Nothing is downloaded; all of it is drawn in the page.

   "Arena" is our own grid of panels in that spirit, not Rivals' picture
   (that isn't ours to copy). "Panels" is the look the game's own maps
   have always had (World.makePanelTexture), now with the depth of its
   grooves and bolts.

   Glass isn't see-through by itself any more: a part's Transparency is
   its own property (world.js partProps), as in Roblox. Only the old maps'
   glass, from before there was one, is still drawn at 0.62.
   ===================================================================== */
'use strict';

/* k: the kind (a part's 8th entry, what the server keeps), n: the name shown (Roblox's), c: its own colour (Roblox's
   default for it; the picker's pictures), u: pictures per unit of a face, S: the picture's size, sh: shininess, sp: how
   bright its highlights are, rf: how much of the sky it reflects, nk: how deep its bumps look, g: its group in the picker */
const MAT_LIST = [
  // the game's own
  { k: 'arena', n: 'Arena', c: '#e9ecf1', u: 0.125, S: 512, sh: 28, sp: 0.08, nk: 3.2, g: 'Game' },
  { k: 'tile', n: 'Panels', c: '#e6e8ec', u: 0.125, S: 512, sh: 26, sp: 0.06, nk: 2.4, g: 'Game' },
  // Roblox's
  { k: 'asphalt', n: 'Asphalt', c: '#505454', u: 0.25, sh: 8, sp: 0.03, nk: 2.6 },
  { k: 'basalt', n: 'Basalt', c: '#4b4a4a', u: 0.25, sh: 12, sp: 0.05, nk: 2.4 },
  { k: 'brick', n: 'Brick', c: '#8a6149', u: 0.25, S: 512, sh: 8, sp: 0.02, nk: 3.4 },
  { k: 'cardboard', n: 'Cardboard', c: '#cfa877', u: 0.25, sh: 5, sp: 0.01, nk: 1.1 },
  { k: 'carpet', n: 'Carpet', c: '#a3a2a5', u: 0.5, sh: 3, sp: 0, nk: 2.2 },
  { k: 'ceramic', n: 'Ceramic Tiles', c: '#b5ad9c', u: 0.25, S: 512, sh: 90, sp: 0.3, rf: 0.06, nk: 3 },
  { k: 'clay', n: 'Clay Roof Tiles', c: '#c9714a', u: 0.25, sh: 24, sp: 0.08, nk: 4 },
  { k: 'cobble', n: 'Cobblestone', c: '#868676', u: 0.25, S: 512, sh: 10, sp: 0.04, nk: 4 },
  { k: 'concrete', n: 'Concrete', c: '#989898', u: 0.25, sh: 8, sp: 0.02, nk: 1.3 },
  { k: 'rust', n: 'Corroded Metal', c: '#688cad', u: 0.25, sh: 30, sp: 0.2, rf: 0.06, nk: 1.6 },
  { k: 'lava', n: 'Cracked Lava', c: '#ff6a20', u: 0.25, sh: 14, sp: 0.05, nk: 3.4 },
  { k: 'diamond', n: 'Diamond Plate', c: '#a8afb0', u: 0.5, sh: 70, sp: 0.5, rf: 0.22, nk: 4 },
  { k: 'fabric', n: 'Fabric', c: '#c2c1a8', u: 1, sh: 4, sp: 0.01, nk: 2.2 },
  { k: 'foil', n: 'Foil', c: '#a8afb0', u: 0.5, sh: 90, sp: 0.7, rf: 0.32, nk: 3.2 },
  { k: 'field', n: 'Force Field', c: '#a3a2a5', u: 0.25 },
  { k: 'glacier', n: 'Glacier', c: '#dde4e5', u: 0.25, sh: 90, sp: 0.42, rf: 0.1, nk: 1.6 },
  { k: 'glass', n: 'Glass', c: '#8aa7a8', u: 0.125, sh: 140, sp: 0.85, rf: 0.28, nk: 0 },
  { k: 'granite', n: 'Granite', c: '#95928b', u: 0.25, sh: 60, sp: 0.22, rf: 0.04, nk: 1.2 },
  { k: 'grass', n: 'Grass', c: '#6f7e3e', u: 0.25, sh: 6, sp: 0.02, nk: 3.6 },
  { k: 'ground', n: 'Ground', c: '#8c8268', u: 0.25, sh: 6, sp: 0.02, nk: 2.4 },
  { k: 'ice', n: 'Ice', c: '#ccd2df', u: 0.25, sh: 100, sp: 0.5, rf: 0.14, nk: 1.4 },
  { k: 'leafy', n: 'Leafy Grass', c: '#6a8640', u: 0.25, sh: 10, sp: 0.04, nk: 3.6 },
  { k: 'leather', n: 'Leather', c: '#6e4935', u: 0.5, sh: 30, sp: 0.12, nk: 1.8 },
  { k: 'limestone', n: 'Limestone', c: '#e6dcb0', u: 0.25, sh: 8, sp: 0.03, nk: 1.5 },
  { k: 'marble', n: 'Marble', c: '#7a7a7a', u: 0.125, S: 512, sh: 80, sp: 0.32, rf: 0.07, nk: 0.6 },
  { k: 'metal', n: 'Metal', c: '#a8afb0', u: 0.25, sh: 60, sp: 0.45, rf: 0.18, nk: 2.6 },
  { k: 'mud', n: 'Mud', c: '#797062', u: 0.25, sh: 40, sp: 0.12, nk: 2.2 },
  { k: 'neon', n: 'Neon', c: '#a3a2a5', u: 0 },
  { k: 'pavement', n: 'Pavement', c: '#8f9087', u: 0.25, sh: 8, sp: 0.03, nk: 2.4 },
  { k: 'pebble', n: 'Pebble', c: '#7a7a76', u: 0.5, sh: 24, sp: 0.1, nk: 4 },
  { k: 'plaster', n: 'Plaster', c: '#cc8e69', u: 0.25, sh: 6, sp: 0.02, nk: 1.6 },
  { k: 'stud', n: 'Plastic', c: '#a3a2a5', u: 0, sh: 28, sp: 0.05 },
  { k: 'rock', n: 'Rock', c: '#636466', u: 0.25, sh: 8, sp: 0.03, nk: 3.2 },
  { k: 'shingles', n: 'Roof Shingles', c: '#424242', u: 0.25, sh: 6, sp: 0.03, nk: 3.6 },
  { k: 'rubber', n: 'Rubber', c: '#202020', u: 0.25, sh: 12, sp: 0.04, nk: 1 },
  { k: 'salt', n: 'Salt', c: '#eeeeec', u: 0.25, sh: 24, sp: 0.1, nk: 2 },
  { k: 'sand', n: 'Sand', c: '#cfcba7', u: 0.25, sh: 6, sp: 0.02, nk: 2 },
  { k: 'sandstone', n: 'Sandstone', c: '#947c5f', u: 0.25, sh: 6, sp: 0.02, nk: 2 },
  { k: 'slate', n: 'Slate', c: '#585956', u: 0.25, sh: 14, sp: 0.06, nk: 2.6 },
  { k: 'smooth', n: 'Smooth Plastic', c: '#a3a2a5', u: 0, sh: 40, sp: 0.1 },
  { k: 'snow', n: 'Snow', c: '#ebfdff', u: 0.25, sh: 18, sp: 0.06, nk: 2 },
  { k: 'wood', n: 'Wood', c: '#ac946c', u: 0.25, S: 512, sh: 16, sp: 0.04, nk: 1.1 },
  { k: 'planks', n: 'Wood Planks', c: '#ac946c', u: 0.25, S: 512, sh: 16, sp: 0.04, nk: 1.8 },
  // the old maps' own (kept so they look as they did): a roof that casts no shadow, a light on a ceiling
  { k: 'ceil', n: 'Roof', c: '#d8dade', u: 0, sh: 40, sp: 0.1, g: 'Old maps' },
  { k: 'ceilLight', n: 'Ceiling Light', c: '#fff4c2', u: 0, g: 'Old maps' }
];
const MAT_BY = {};
for (const d of MAT_LIST) MAT_BY[d.k] = d;

/* the drawing kit: seeded random numbers, value noise and cellular (Voronoi) noise that repeat across the picture's
   edges (every picture tiles), smoothstep */
const MG = {
  rng(seed) { let s = ((seed >>> 0) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; },
  hash(i, j, k) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((k | 0) + 1013, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  ss(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
  cl(t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
  /** value noise with px x py cells across the picture (u, v from 0 to 1), repeating at its edges */
  noise(px, py, rnd) {
    px = Math.max(1, Math.min(512, px | 0)); py = Math.max(1, Math.min(512, py | 0));
    const g = new Float32Array(px * py);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    return (u, v) => {
      const x = u * px, y = v * py;
      let xi = Math.floor(x), yi = Math.floor(y);
      const fx = x - xi, fy = y - yi;
      xi = ((xi % px) + px) % px; yi = ((yi % py) + py) % py;
      const x1 = xi + 1 === px ? 0 : xi + 1, y1 = yi + 1 === py ? 0 : yi + 1;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = g[yi * px + xi], b = g[yi * px + x1], c = g[y1 * px + xi], d = g[y1 * px + x1];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  },
  /** octaves of it, each twice as fine, gain as strong as the last */
  fbm(px, py, oct, rnd, gain) {
    const ns = [], w = [];
    let a = 1, t = 0;
    for (let i = 0; i < oct; i++) { ns.push(MG.noise(px << i, py << i, rnd)); w.push(a); t += a; a *= gain || 0.5; }
    return (u, v) => { let s = 0; for (let i = 0; i < ns.length; i++) s += ns[i](u, v) * w[i]; return s / t; };
  },
  /** ridged octaves: sharp crests where the noise is half way (rock, creases) */
  ridge(px, py, oct, rnd) {
    const f = [];
    for (let i = 0; i < oct; i++) f.push(MG.noise(px << i, py << i, rnd));
    return (u, v) => { let s = 0, a = 1, t = 0; for (const n of f) { const r = 1 - Math.abs(2 * n(u, v) - 1); s += r * r * a; t += a; a *= 0.5; } return s / t; };
  },
  /** cells: about G x G points; o.d1, o.d2 the nearest two's distances (picture widths), o.id the nearest's, o.px, o.py where
      it is (not wrapped: next to u, v) */
  cells(G, rnd, jit) {
    const j = jit === undefined ? 0.9 : jit, pts = new Float32Array(G * G * 2);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      pts[(y * G + x) * 2] = (x + 0.5 + (rnd() - 0.5) * j) / G;
      pts[(y * G + x) * 2 + 1] = (y + 0.5 + (rnd() - 0.5) * j) / G;
    }
    return (u, v, o) => {
      const ci = Math.floor(u * G), cj = Math.floor(v * G);
      let d1 = 9, d2 = 9, id = 0, bx = 0, by = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const ii = ci + di, jj = cj + dj, wi = ((ii % G) + G) % G, wj = ((jj % G) + G) % G, k = wj * G + wi;
        const px = pts[k * 2] + Math.floor(ii / G), py = pts[k * 2 + 1] + Math.floor(jj / G);
        const dx = u - px, dy = v - py, d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; id = k; bx = px; by = py; } else if (d < d2) d2 = d;
      }
      o.d1 = d1; o.d2 = d2; o.id = id; o.px = bx; o.py = by;
      return o;
    };
  }
};

/* the pictures. Each fills g.H (the surface's height, 0 low to 1 high) and g.A (its brightness, near 1: the part's own colour)
   or g.C (r, g, b: a material with colours of its own, corroded metal's rust); some g.E (glowing: cracked lava's cracks) or
   g.P (how shiny each spot is: a tile's glaze, not its grout). u, v run 0 to 1 across the picture, x, y are its pixels */
const MAT_GEN = {
  arena(g) {
    // our own arena grid (their ask: "roblox rivals arena texture"): 4 x 4 square panels a picture (each 2 units: 4 studs),
    // every other one a shade darker, a crisp groove between them and a soft bevel up to each face
    const S = g.S, T = S / 4, gw = S / 512 * 2.4, bw = S / 512 * 7, fine = g.fbm(16, 16, 4), big = g.fbm(2, 2, 3);
    g.each((i, u, v, x, y) => {
      const tx = Math.floor(x / T), ty = Math.floor(y / T), lx = x + 0.5 - tx * T, ly = y + 0.5 - ty * T;
      const e = Math.min(lx, ly, T - lx, T - ly), f = fine(u, v);
      let h = 1, a = ((tx + ty) % 2 ? 0.945 : 0.99) * (0.985 + 0.028 * MG.hash(tx, ty, 3)) * (0.975 + 0.035 * f + 0.02 * big(u, v));
      if (e < gw) { h = 0; a *= 0.6; }
      else if (e < gw + bw) { const k = (e - gw) / bw; h = MG.ss(k); a *= 0.84 + 0.16 * k; }
      g.H[i] = h * 0.92 + 0.08 * f; g.A[i] = a;
    });
  },
  tile(g) {
    // the game's own panels: their picture as it's always been (World.makePanelTexture); here their depth only: the groove
    // round each, its bevel, a bolt in each corner
    const S = g.S, P = S / 2, k = S / 512;
    g.canvas = World.tileTex && World.tileTex.image;
    g.each((i, u, v, x, y) => {
      const lx = (x % P) + 0.5, ly = (y % P) + 0.5, e = Math.min(lx, ly, P - lx, P - ly);
      let h = e < 2 * k ? 0 : e < 8 * k ? MG.ss((e - 2 * k) / (6 * k)) : 1;
      for (const bx of [16 * k, P - 16 * k]) for (const by of [16 * k, P - 16 * k]) {
        const d = Math.hypot(lx - bx, ly - by) / (4.5 * k);
        if (d < 1) h += 0.7 * Math.sqrt(1 - d * d);
      }
      g.H[i] = h;
    });
  },
  wood(g) {
    // straight grain along it (Roblox's: fine, faint), late wood a thin darker line, fibres, no knots
    const warp = g.fbm(2, 6, 4), fib = g.noise(3, 120), fib2 = g.noise(2, 240), broad = g.fbm(2, 3, 3);
    g.each((i, u, v) => {
      const t = v * 22 + warp(u, v) * 1.3, r = t - Math.floor(t);
      const late = MG.ss((r - 0.7) / 0.16) * (1 - MG.ss((r - 0.93) / 0.07)), f = fib(u, v), f2 = fib2(u, v);
      g.A[i] = 0.95 - 0.09 * late - 0.05 * (f - 0.5) - 0.03 * (f2 - 0.5) + 0.04 * (broad(u, v) - 0.5);
      g.H[i] = 0.55 - 0.12 * late + 0.1 * f + 0.04 * f2;
    });
  },
  planks(g) {
    // six planks across a picture (each about 1.3 studs), each its own shade, straight fine grain, a thin seam between
    // them and an end joint along each, staggered
    const S = g.S, rows = 6, warp = g.fbm(2, 8, 4), fib = g.noise(3, 140), seam = S / 512 * 2.2, bev = S / 512 * 4;
    g.each((i, u, v) => {
      const j = Math.floor(v * rows), lv = v * rows - j, uj = MG.hash(j, 7, 1), du = u - uj - Math.floor(u - uj);
      const sh = 0.86 + 0.13 * MG.hash(j, 0, 2);
      const t = lv * 4 + warp(u + MG.hash(j, 0, 4), v) * 1.1 + MG.hash(j, 0, 5) * 5, r = t - Math.floor(t);
      const late = MG.ss((r - 0.7) / 0.16) * (1 - MG.ss((r - 0.93) / 0.07)), f = fib(u, v);
      let a = sh * (0.97 - 0.09 * late - 0.05 * (f - 0.5)), h = 0.7 - 0.1 * late + 0.08 * f;
      const ej = Math.min(Math.min(lv, 1 - lv) * S / rows, Math.min(du, 1 - du) * S);
      if (ej < seam) { a *= 0.62; h = 0.1; } else if (ej < seam + bev) { const k = (ej - seam) / bev; h *= MG.ss(k) * 0.4 + 0.6; a *= 0.9 + 0.1 * k; }
      g.A[i] = a; g.H[i] = h;
    });
  },
  brick(g) {
    // running bond: 8 rows of 4 a picture (a brick 1 unit long, half a unit high), mortar between, chipped edges
    const S = g.S, rows = 8, per = 4, mw = S / 512 * 3.2, n = g.fbm(8, 8, 4), fine = g.noise(70, 70), edgeN = g.fbm(24, 24, 2);
    g.each((i, u, v) => {
      const r = Math.floor(v * rows), off = r % 2 ? 0.5 / per : 0, uu = u + off - Math.floor(u + off), c = Math.floor(uu * per);
      const lx = uu * per - c, ly = v * rows - r, ex = Math.min(lx, 1 - lx) * S / per, ey = Math.min(ly, 1 - ly) * S / rows;
      const e = Math.min(ex, ey) + (edgeN(u, v) - 0.5) * 4, f = fine(u, v), nn = n(u, v);
      if (e < mw) { g.A[i] = 1.02 - 0.12 * f; g.H[i] = 0.12 + 0.1 * f; return; }
      const k = MG.cl((e - mw) / 4);
      g.A[i] = (0.7 + 0.2 * MG.hash(r, c, 9)) * (0.9 + 0.16 * nn) * (0.95 + 0.1 * f) * (0.9 + 0.1 * k);
      g.H[i] = 0.55 + 0.35 * MG.ss(k) + 0.14 * (nn - 0.5) + 0.06 * f;
    });
  },
  cobble(g) {
    // round stones in a dark bed: each its own shade, domed, rough
    const C = g.cells(5, g.rnd, 0.85), o = {}, n = g.fbm(8, 8, 4), fine = g.noise(64, 64);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 5, f = fine(u, v), nn = n(u, v), dome = MG.ss(e / 0.45);
      if (e < 0.07) { g.A[i] = 0.5 + 0.12 * f; g.H[i] = 0.05 * f; return; }
      g.A[i] = (0.66 + 0.28 * MG.hash(o.id, 1, 3)) * (0.86 + 0.2 * nn) * (0.84 + 0.16 * dome);
      g.H[i] = dome * (0.78 + 0.22 * nn) + 0.05 * f;
    });
  },
  concrete(g) {
    // smooth, a soft mottle, fine grit and a few tiny pores (not holes)
    const m = g.fbm(4, 4, 5), fine = g.noise(128, 128), fine2 = g.noise(220, 220);
    g.each((i, u, v) => { const a = m(u, v), f = fine(u, v); g.A[i] = 0.9 + 0.08 * a + 0.04 * (f - 0.5) + 0.02 * (fine2(u, v) - 0.5); g.H[i] = 0.5 + 0.1 * a + 0.08 * f; });
    g.pits(240, 0.4, 1.1, 0.16, 0.9);
  },
  ceramic(g) {
    // 4 x 4 glazed tiles a picture, thin matte grout
    const S = g.S, T = S / 4, gw = S / 512 * 2.6, bw = S / 512 * 3.5, fine = g.fbm(16, 16, 3);
    g.each((i, u, v, x, y) => {
      const tx = Math.floor(x / T), ty = Math.floor(y / T), lx = x + 0.5 - tx * T, ly = y + 0.5 - ty * T;
      const e = Math.min(lx, ly, T - lx, T - ly), f = fine(u, v);
      if (e < gw) { g.A[i] = 1.04 - 0.08 * f; g.H[i] = 0; g.P[i] = 0.12; return; }
      const k = MG.cl((e - gw) / bw);
      g.A[i] = (0.88 + 0.08 * MG.hash(tx, ty, 5)) * (0.98 + 0.03 * f);
      g.H[i] = MG.ss(k) * (0.97 + 0.03 * f); g.P[i] = 1;
    });
  },
  diamond(g) {
    // raised diamonds on brushed steel, every other one turned the other way
    const n = 6, br = g.noise(2, 150), br2 = g.noise(3, 60);
    g.each((i, u, v) => {
      const cx = u * n, cy = v * n, ii = Math.floor(cx), jj = Math.floor(cy), lx = cx - ii - 0.5, ly = cy - jj - 0.5, s = (ii + jj) % 2 ? 1 : -1;
      const px = (lx + s * ly) * 0.7071, py = (-s * lx + ly) * 0.7071, d = (px / 0.37) * (px / 0.37) + (py / 0.085) * (py / 0.085);
      const dome = d < 1 ? Math.sqrt(1 - d) : 0, b = br(u, v), b2 = br2(u, v);
      g.A[i] = 0.78 + 0.1 * b + 0.05 * b2 + 0.12 * dome;
      g.H[i] = 0.3 + 0.03 * b + 0.7 * MG.ss(dome * 1.6);
    });
  },
  metal(g) {
    // brushed sheet metal, a panel a picture: its seams, a row of rivets along them
    const S = g.S, b1 = g.noise(2, 170), b2 = g.noise(5, 80), m = g.fbm(3, 3, 3), sw = S / 256 * 1.4;
    g.each((i, u, v, x, y) => {
      const ex = Math.min(x + 0.5, S - x - 0.5), ey = Math.min(y + 0.5, S - y - 0.5), e = Math.min(ex, ey), b = b1(u, v);
      let a = 0.8 + 0.1 * b + 0.05 * b2(u, v) + 0.04 * m(u, v), h = 0.5 + 0.06 * b;
      if (e < sw) { a *= 0.55; h = 0; } else if (e < sw + 3) h *= 0.6 + 0.4 * MG.ss((e - sw) / 3);
      // (rivets: 8 a side, 7 px in from each seam)
      const k = S / 8, rr = S / 256 * 2.6;
      for (const [cx, cy] of [[((Math.floor(x / k) + 0.5) * k), 7 * S / 256], [((Math.floor(x / k) + 0.5) * k), S - 7 * S / 256], [7 * S / 256, ((Math.floor(y / k) + 0.5) * k)], [S - 7 * S / 256, ((Math.floor(y / k) + 0.5) * k)]]) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rr;
        if (d < 1) { const dm = Math.sqrt(1 - d * d); h = Math.max(h, 0.5 + 0.5 * dm); a = Math.min(1.05, a + 0.1 * dm); }
      }
      g.A[i] = a; g.H[i] = h;
    });
  },
  rust(g) {
    // corroded metal: steel under rust that spreads in soft, speckled patches (colours of its own), rougher where it's rusted
    g.color();
    const b1 = g.noise(2, 160), m = g.fbm(7, 7, 4), m2 = g.fbm(28, 28, 3), fine = g.noise(110, 110), sp = g.noise(90, 90);
    g.each((i, u, v) => {
      const b = b1(u, v), f = fine(u, v), mk = MG.cl(MG.ss((m(u, v) + 0.55 * (m2(u, v) - 0.5) - 0.47) / 0.16) + 0.6 * MG.ss((sp(u, v) - 0.7) / 0.1));
      const steel = 0.8 + 0.08 * b + 0.04 * f, r = 0.78 + 0.22 * f;
      g.C[i * 3] = steel + (0.98 * r - steel) * mk; g.C[i * 3 + 1] = steel + (0.62 * r - steel) * mk; g.C[i * 3 + 2] = steel + (0.44 * r - steel) * mk;
      g.H[i] = 0.45 + 0.03 * b + mk * (0.08 + 0.14 * f);
      g.P[i] = 1 - 0.8 * mk;
    });
  },
  foil(g) {
    // crumpled foil: little flat facets, each tipped its own way
    const C = g.cells(11, g.rnd, 1), o = {}, fine = g.noise(80, 80);
    g.each((i, u, v) => {
      C(u, v, o);
      const gx = (MG.hash(o.id, 1, 1) - 0.5) * 2.2, gy = (MG.hash(o.id, 2, 1) - 0.5) * 2.2;
      g.H[i] = 0.5 + (gx * (u - o.px) + gy * (v - o.py)) * 11 + 0.05 * fine(u, v);
      g.A[i] = 0.9 + 0.08 * MG.hash(o.id, 3, 1);
    });
  },
  marble(g) {
    // veins through a soft cloud: a strong vein and finer ones, polished flat
    const t1 = g.fbm(3, 3, 6, 0.55), t2 = g.fbm(5, 5, 5, 0.55), cloud = g.fbm(4, 4, 4);
    g.each((i, u, v) => {
      const s1 = u * 2 + v + t1(u, v) * 3.4, s2 = u - v * 2 + t2(u, v) * 4.2;
      const v1 = Math.pow(1 - Math.abs(Math.sin(Math.PI * s1)), 14), v2 = Math.pow(1 - Math.abs(Math.sin(Math.PI * s2)), 26);
      g.A[i] = 0.97 - 0.45 * v1 - 0.22 * v2 + 0.05 * (cloud(u, v) - 0.5);
      g.H[i] = 0.5 - 0.05 * v1;
    });
  },
  granite(g) {
    // flecks of three minerals in a grey ground
    const f1 = g.noise(90, 90), f2 = g.noise(60, 60), f3 = g.noise(130, 130), m = g.fbm(4, 4, 4);
    g.each((i, u, v) => {
      const dark = MG.ss((f1(u, v) - 0.63) / 0.06), light = MG.ss((f2(u, v) - 0.66) / 0.05), mid = MG.ss((f3(u, v) - 0.6) / 0.08);
      g.A[i] = 0.82 + 0.08 * m(u, v) - 0.38 * dark + 0.16 * light - 0.1 * mid;
      g.H[i] = 0.5 + 0.06 * (light - dark);
    });
  },
  slate(g) {
    // flaking layers: flat plates a step above one another (terraces of a slow noise), each step's edge chipped
    const L = g.fbm(3, 3, 5), chip = g.noise(48, 48), fine = g.noise(120, 120), streak = g.noise(4, 60);
    g.each((i, u, v) => {
      const t = L(u, v) * 6 + 0.25 * (chip(u, v) - 0.5), st = Math.floor(t), fr = t - st, f = fine(u, v);
      g.H[i] = (st + MG.ss(fr / 0.14)) / 6 + 0.03 * f;
      g.A[i] = (0.84 + 0.07 * MG.hash(st, 3, 4) + 0.04 * (f - 0.5) + 0.04 * (streak(u, v) - 0.5)) * (fr < 0.1 ? 0.92 + 0.8 * fr : 1);
    });
  },
  basalt(g) {
    // dark, rough and grainy, a few thin fissures
    const rd = g.ridge(6, 6, 4, g.rnd), m = g.fbm(4, 4, 4), sp = g.noise(140, 140), C = g.cells(4, g.rnd, 0.9), o = {};
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 4, crack = e < 0.02 ? 1 - e / 0.02 : 0, r = rd(u, v), s2 = sp(u, v);
      g.A[i] = (0.84 + 0.08 * m(u, v) + 0.1 * (s2 - 0.5) + 0.06 * r) * (1 - 0.16 * crack);
      g.H[i] = 0.3 + 0.4 * r + 0.15 * m(u, v) + 0.08 * s2 - 0.22 * crack;
    });
  },
  rock(g) {
    // craggy rock: ridged relief, the low places a touch darker, a few thin cracks (no outlines)
    const rd = g.ridge(5, 5, 5, g.rnd), m = g.fbm(3, 3, 4), fine = g.noise(110, 110), C = g.cells(4, g.rnd, 0.9), o = {};
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 4, crack = e < 0.018 ? 1 - e / 0.018 : 0, f = fine(u, v);
      const h = 0.2 + 0.55 * rd(u, v) + 0.2 * m(u, v) + 0.05 * f - 0.2 * crack;
      g.H[i] = h; g.A[i] = (0.8 + 0.18 * MG.cl(h) + 0.04 * (f - 0.5)) * (1 - 0.14 * crack);
    });
  },
  limestone(g) {
    // pale, soft clouds, faint beds, fine pores
    const m = g.fbm(4, 4, 5), w = g.fbm(3, 3, 3), fine = g.noise(150, 150);
    g.each((i, u, v) => { const a = m(u, v), b = Math.sin(2 * Math.PI * (v * 5 + 0.7 * w(u, v))), f = fine(u, v); g.A[i] = 0.92 + 0.05 * a + 0.02 * b + 0.03 * (f - 0.5); g.H[i] = 0.5 + 0.1 * a + 0.03 * b + 0.07 * f; });
    g.pits(320, 0.4, 1.2, 0.14, 0.9);
  },
  sandstone(g) {
    // strata along it, a little wavy, gritty
    const w = g.fbm(3, 3, 4), grain = g.noise(128, 128), grain2 = g.noise(64, 64);
    g.each((i, u, v) => {
      const t = v * 9 + w(u, v) * 1.7, band = Math.sin(2 * Math.PI * t), band2 = Math.sin(2 * Math.PI * t * 3), f = grain(u, v);
      g.A[i] = 0.84 + 0.07 * band + 0.03 * band2 + 0.08 * (f - 0.5) + 0.04 * (grain2(u, v) - 0.5);
      g.H[i] = 0.5 + 0.07 * band + 0.03 * band2 + 0.12 * f;
    });
  },
  pebble(g) {
    const C = g.cells(9, g.rnd, 0.9), o = {}, fine = g.noise(60, 60);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 9, f = fine(u, v);
      if (e < 0.12) { g.A[i] = 0.46 + 0.1 * f; g.H[i] = 0; return; }
      const dome = Math.sqrt(MG.cl((e - 0.12) / 0.6));
      g.A[i] = (0.68 + 0.3 * MG.hash(o.id, 6, 2)) * (0.88 + 0.12 * dome) * (0.96 + 0.06 * f);
      g.H[i] = dome;
    });
  },
  asphalt(g) {
    const fine = g.noise(96, 96), m = g.fbm(8, 8, 3);
    g.each((i, u, v) => { g.A[i] = 0.8 + 0.08 * fine(u, v) + 0.06 * m(u, v); g.H[i] = 0.4 + 0.15 * fine(u, v); });
    g.stones(1500, 0.6, 1.9, 0.62, 1.12, 0.45);
  },
  pavement(g) {
    // big square slabs (2 x 2 a picture), grooves between, stains and grit
    const S = g.S, T = S / 2, gw = S / 256 * 1.3, m = g.fbm(4, 4, 5), grain = g.noise(128, 128);
    g.each((i, u, v, x, y) => {
      const lx = (x % T) + 0.5, ly = (y % T) + 0.5, e = Math.min(lx, ly, T - lx, T - ly), f = grain(u, v);
      let a = 0.86 + 0.08 * m(u, v) + 0.06 * (f - 0.5), h = 0.6 + 0.1 * f;
      if (e < gw) { a *= 0.55; h = 0; } else if (e < gw + 2.5) h *= 0.5 + 0.5 * MG.ss((e - gw) / 2.5);
      g.A[i] = a; g.H[i] = h;
    });
    g.pits(500, 0.5, 1.2, 0.2, 0.75);
  },
  grass(g) {
    // a mottled ground under thousands of blades, their tips lighter
    const m = g.fbm(4, 4, 4);
    g.each((i, u, v) => { g.A[i] = 0.62 + 0.14 * m(u, v); g.H[i] = 0.2; });
    g.blades(Math.round(g.S * g.S / 9), 3, 9);
  },
  leafy(g) {
    const m = g.fbm(4, 4, 4);
    g.each((i, u, v) => { g.A[i] = 0.6 + 0.14 * m(u, v); g.H[i] = 0.2; });
    g.blades(Math.round(g.S * g.S / 18), 3, 8);
    g.leaves(Math.round(g.S * g.S / 90));
  },
  sand(g) {
    // fine grain in wind ripples (a gentle side and a steep one)
    const grain = g.noise(160, 160), grain2 = g.noise(80, 80), w = g.fbm(2, 4, 4);
    g.each((i, u, v) => {
      const t = v * 7 + w(u, v) * 1.5 + 0.12 * Math.sin(2 * Math.PI * u * 2), r = t - Math.floor(t), prof = r < 0.72 ? r / 0.72 : (1 - r) / 0.28, f = grain(u, v);
      g.A[i] = 0.92 + 0.025 * prof + 0.08 * (f - 0.5) + 0.04 * (grain2(u, v) - 0.5);
      g.H[i] = 0.14 * MG.ss(prof) + 0.16 * f;
    });
  },
  snow(g) {
    const m = g.fbm(4, 4, 5), fine = g.noise(96, 96);
    g.each((i, u, v) => { const a = m(u, v), f = fine(u, v); g.A[i] = 0.95 + 0.04 * a + 0.03 * f; g.H[i] = 0.5 + 0.32 * a + 0.05 * f; });
  },
  ice(g) {
    const C = g.cells(4, g.rnd, 0.9), o = {}, m = g.fbm(3, 3, 5);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 4, crack = e < 0.02 ? 1 - e / 0.02 : 0, a = m(u, v);
      g.A[i] = 0.9 + 0.08 * a + 0.1 * crack; g.H[i] = 0.5 + 0.06 * a - 0.12 * crack;
    });
  },
  glacier(g) {
    // smooth glossy ice, a soft cloud in it, thin cracks
    const C = g.cells(3, g.rnd, 0.9), o = {}, m = g.fbm(3, 3, 5), fine = g.noise(64, 64);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 3, crack = e < 0.016 ? 1 - e / 0.016 : 0, a = m(u, v);
      g.A[i] = (0.9 + 0.08 * a + 0.02 * fine(u, v)) * (1 - 0.14 * crack); g.H[i] = 0.5 + 0.12 * a - 0.22 * crack;
      g.P[i] = 1 - 0.4 * crack;
    });
  },
  mud(g) {
    // soft lumps, with wet, smooth puddles between them (a little darker, shinier)
    const m = g.fbm(4, 4, 5), lumps = g.fbm(10, 10, 3), fine = g.noise(90, 90);
    g.each((i, u, v) => {
      const pu = MG.ss((m(u, v) - 0.56) / 0.14), l = lumps(u, v);
      g.A[i] = (0.86 + 0.1 * l + 0.03 * (fine(u, v) - 0.5)) * (1 - 0.1 * pu); g.H[i] = 0.42 + (0.3 * l + 0.08 * fine(u, v)) * (1 - pu); g.P[i] = 0.25 + 0.75 * pu;
    });
  },
  ground(g) {
    // dirt: a soft mottle, grit, small stones
    const m = g.fbm(4, 4, 5), grit = g.noise(110, 110), grit2 = g.noise(220, 220);
    g.each((i, u, v) => {
      const a = m(u, v), gr = grit(u, v);
      g.A[i] = 0.84 + 0.1 * a + 0.07 * (gr - 0.5) + 0.03 * (grit2(u, v) - 0.5); g.H[i] = 0.4 + 0.22 * a + 0.12 * gr;
    });
    g.stones(110, 0.8, 2.2, 0.9, 1.06, 0.4);
  },
  salt(g) {
    // a dry crust: flat plates, thin ridges thrown up along their edges, crystalline grit
    const C = g.cells(5, g.rnd, 0.9), o = {}, fine = g.noise(110, 110), m = g.fbm(3, 3, 3);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 5, rg = MG.ss(1 - e / 0.06), f = fine(u, v);
      g.A[i] = 0.95 + 0.03 * f + 0.03 * rg + 0.02 * (m(u, v) - 0.5); g.H[i] = 0.4 + 0.32 * rg + 0.1 * f;
    });
  },
  plaster(g) {
    const sw = g.fbm(3, 3, 5, 0.6), fine = g.noise(128, 128);
    g.each((i, u, v) => { const a = sw(u, v), f = fine(u, v); g.A[i] = 0.94 + 0.04 * a + 0.02 * f; g.H[i] = 0.5 + 0.38 * a + 0.05 * f; });
  },
  fabric(g) {
    // a plain weave: threads over and under each other
    const N = 32, fib = g.noise(64, 64);
    g.each((i, u, v) => {
      const cx = u * N, cy = v * N, ii = Math.floor(cx), jj = Math.floor(cy), fx = cx - ii, fy = cy - jj;
      const up = (ii + jj) % 2 === 0, p = up ? Math.sin(Math.PI * fx) : Math.sin(Math.PI * fy), h = 0.25 + 0.75 * p * (0.75 + 0.25 * (up ? Math.sin(Math.PI * fy) : Math.sin(Math.PI * fx)));
      g.H[i] = h; g.A[i] = 0.74 + 0.22 * h + 0.04 * fib(u, v);
    });
  },
  carpet(g) {
    const tuft = g.noise(128, 128), t2 = g.noise(64, 64), m = g.fbm(4, 4, 3);
    g.each((i, u, v) => { const a = tuft(u, v), b = t2(u, v); g.H[i] = 0.4 + 0.4 * a + 0.2 * b; g.A[i] = 0.8 + 0.14 * a + 0.05 * m(u, v); });
  },
  leather(g) {
    // pebbled grain, and a few creases
    const C = g.cells(40, g.rnd, 0.95), o = {}, cr = g.fbm(3, 5, 4);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 40, n = cr(u, v), crease = MG.ss((0.02 - Math.abs(n - 0.5)) / 0.02);
      g.H[i] = MG.ss(e / 0.5) * 0.5 + 0.5 - 0.15 * crease;
      g.A[i] = (0.9 + 0.05 * MG.hash(o.id, 8, 1)) * (1 - 0.06 * crease) * (0.95 + 0.05 * MG.ss(e / 0.5));
    });
  },
  rubber(g) {
    const fine = g.noise(64, 64), m = g.fbm(4, 4, 3);
    g.each((i, u, v) => { g.A[i] = 0.93 + 0.04 * m(u, v) + 0.02 * fine(u, v); g.H[i] = 0.5 + 0.08 * fine(u, v); });
  },
  cardboard(g) {
    // its flutes showing faintly through, paper fibres, a few marks
    const fib = g.noise(6, 140), bl = g.fbm(3, 3, 4), fine = g.noise(90, 90);
    g.each((i, u, v) => {
      const fl = Math.sin(2 * Math.PI * u * 24), mark = MG.ss((bl(u, v) - 0.62) / 0.1);
      g.H[i] = 0.5 + 0.12 * fl + 0.06 * fib(u, v); g.A[i] = 0.92 + 0.05 * (fib(u, v) - 0.5) + 0.02 * fl - 0.07 * mark + 0.02 * fine(u, v);
    });
  },
  shingles(g) {
    // rows of tabs (8 rows, 6 tabs a row, staggered), thicker toward their lower edge, slots between, gritty
    const rows = 8, per = 6, grit = g.noise(110, 110), grit2 = g.noise(55, 55), gap = 0.05;
    g.each((i, u, v) => {
      const r = Math.floor(v * rows), lv = v * rows - r, off = r % 2 ? 0.5 / per : 0, uu = u + off - Math.floor(u + off);
      const c = Math.floor(uu * per), lx = uu * per - c, f = grit(u, v);
      let a = (0.74 + 0.18 * MG.hash(r, c, 11)) * (0.86 + 0.18 * f) * (0.95 + 0.08 * grit2(u, v)), h = 0.25 + 0.6 * lv + 0.08 * f;
      if (lx < gap || lx > 1 - gap) { a *= 0.45; h = 0.05; }
      if (lv > 0.94) a *= 0.8;
      g.A[i] = a; g.H[i] = h;
    });
  },
  clay(g) {
    // barrel tiles: rounded columns, each row's lip over the next
    const cols = 6, rows = 4, fine = g.noise(64, 64);
    g.each((i, u, v) => {
      const c = Math.floor(u * cols), fx = u * cols - c, r = Math.floor(v * rows), lv = v * rows - r, bar = Math.sin(Math.PI * fx);
      g.H[i] = 0.15 + 0.55 * bar + 0.3 * lv;
      g.A[i] = (0.8 + 0.16 * MG.hash(r, c, 12)) * (0.88 + 0.12 * bar) * (lv > 0.93 ? 0.72 : 1) * (0.97 + 0.05 * fine(u, v));
    });
  },
  lava(g) {
    // dark rock plates, the cracks between them glowing (g.E)
    const C = g.cells(3, g.rnd, 0.9), o = {}, rock = g.fbm(8, 8, 5), fl = g.noise(32, 32);
    g.each((i, u, v) => {
      C(u, v, o);
      const e = (o.d2 - o.d1) * 4, cr = MG.ss(1 - e / 0.055), r = rock(u, v);
      g.A[i] = 0.24 + 0.16 * r + 0.75 * cr; g.H[i] = (1 - cr) * (0.55 + 0.35 * r);
      g.E[i] = Math.pow(cr, 1.4) * (0.75 + 0.25 * fl(u, v));
    });
  },
  glass(g) {
    const st = g.noise(2, 64);
    g.each((i, u, v) => { g.A[i] = 0.97 + 0.03 * st(u, v); g.H[i] = 0.5; });
  },
  field(g) {
    // Force Field: a glowing net of three sets of lines (drawn added on: world.js), drifting
    const sp = g.noise(64, 64);
    g.each((i, u, v) => {
      const line = t => { const r = t - Math.floor(t); return MG.ss(1 - Math.abs(r - 0.5) * 2 / 0.12); };
      const a = Math.max(line(u * 8 + 0.5), line(u * 4 + v * 7), line(u * 4 - v * 7));
      g.A[i] = 0.1 + 0.85 * a + 0.12 * MG.ss((sp(u, v) - 0.7) / 0.1);
      g.H[i] = 0.5;
    });
  }
};

const MatLib = {
  cache: {},       // kind -> { map, normal, spec, emis } (THREE textures)
  def(k) { return MAT_BY[k] || MAT_BY.smooth; },
  has(k) { return !!MAT_BY[k]; },
  /** pictures per unit of a face (0: none, a flat colour) */
  uv(k) { return (MAT_BY[k] || {}).u || 0; },
  name(k) { return (MAT_BY[k] || { n: 'Plastic' }).n; },
  /** its pictures, drawn the first time they're wanted (null: it has none) */
  tex(k) {
    if (this.cache[k] !== undefined) return this.cache[k];
    const d = MAT_BY[k], gen = MAT_GEN[k];
    if (!d || !gen) return (this.cache[k] = null);
    const t0 = performance.now(), g = this.canvasFor(k, d, gen), out = {};
    const tex = (c, srgb) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 8;
      return t;
    };
    out.map = tex(g.albedo, true);
    if (g.normal) out.normal = tex(g.normal, false);
    if (g.spec) out.spec = tex(g.spec, false);
    if (g.emis) out.emis = tex(g.emis, true);
    out.ms = performance.now() - t0;
    return (this.cache[k] = out);
  },
  /** draw one: its pictures as canvases { albedo, normal, spec, emis } */
  canvasFor(k, d, gen) {
    const S = d.S || 256, N = S * S, rnd = MG.rng(1009 + [...k].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    const g = {
      S, rnd, H: new Float32Array(N), A: new Float32Array(N).fill(1), C: null, E: null, P: null, canvas: null,
      noise: (px, py) => MG.noise(px, py, rnd), fbm: (px, py, o, gain) => MG.fbm(px, py, o, rnd, gain), ridge: MG.ridge, cells: MG.cells,
      color() { this.C = new Float32Array(N * 3).fill(1); },
      each(fn) {
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) fn(y * S + x, (x + 0.5) / S, (y + 0.5) / S, x, y);
      },
      /** n small round dents (r0..r1 px across, depth deep, darkened to dark) anywhere */
      pits(n, r0, r1, deep, dark) {
        for (let k = 0; k < n; k++) {
          const cx = rnd() * S, cy = rnd() * S, r = r0 + rnd() * (r1 - r0), R = Math.ceil(r) + 1;
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const px = Math.floor(cx) + dx, py = Math.floor(cy) + dy, d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / r;
            if (d >= 1) continue;
            const i = (((py % S) + S) % S) * S + (((px % S) + S) % S), w = 1 - d * d;
            this.H[i] -= deep * w; this.A[i] *= 1 - (1 - dark) * w;
          }
        }
      },
      /** n small stones (domes r0..r1 px across, each a shade from s0 to s1, up by up) */
      stones(n, r0, r1, s0, s1, up) {
        for (let k = 0; k < n; k++) {
          const cx = rnd() * S, cy = rnd() * S, r = r0 + rnd() * (r1 - r0), R = Math.ceil(r) + 1, sh = s0 + rnd() * (s1 - s0);
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const px = Math.floor(cx) + dx, py = Math.floor(cy) + dy, d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / r;
            if (d >= 1) continue;
            const i = (((py % S) + S) % S) * S + (((px % S) + S) % S), dm = Math.sqrt(1 - d * d);
            this.H[i] = Math.max(this.H[i], 0.4 + up * dm); this.A[i] = sh * (0.9 + 0.1 * dm);
          }
        }
      },
      /** n blades of grass, l0..l1 px long, leaning, their tips lighter and higher */
      blades(n, l0, l1) {
        for (let k = 0; k < n; k++) {
          const x0 = rnd() * S, y0 = rnd() * S, len = l0 + rnd() * (l1 - l0), lean = (rnd() - 0.5) * 0.8, base = 0.62 + rnd() * 0.16;
          for (let t = 0; t <= len; t += 0.7) {
            const px = Math.floor(x0 + lean * t), py = Math.floor(y0 - t), i = (((py % S) + S) % S) * S + (((px % S) + S) % S), f = t / len;
            this.A[i] = base + 0.32 * f; this.H[i] = Math.max(this.H[i], 0.2 + 0.8 * f);
          }
        }
      },
      /** n clovers: three round leaves each */
      leaves(n) {
        for (let k = 0; k < n; k++) {
          const cx = rnd() * S, cy = rnd() * S, rot = rnd() * 6.28, sh = 0.72 + rnd() * 0.24;
          for (let l = 0; l < 3; l++) {
            const a = rot + l * 2.094, lx = cx + Math.cos(a) * 2.3, ly = cy + Math.sin(a) * 2.3, r = 2.1 + rnd() * 0.8, R = 4;
            for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
              const px = Math.floor(lx) + dx, py = Math.floor(ly) + dy, d = Math.hypot(px + 0.5 - lx, py + 0.5 - ly) / r;
              if (d >= 1) continue;
              const i = (((py % S) + S) % S) * S + (((px % S) + S) % S), dm = Math.sqrt(1 - d * d);
              this.H[i] = Math.max(this.H[i], 0.55 + 0.45 * dm); this.A[i] = sh * (0.86 + 0.14 * dm);
            }
          }
        }
      }
    };
    if (k === 'lava') g.E = new Float32Array(N);
    if (['ceramic', 'rust', 'glacier', 'mud'].includes(k)) g.P = new Float32Array(N).fill(1);
    gen(g);
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
    const put = (c, fill) => { const x = c.getContext('2d'), im = x.createImageData(S, S); fill(im.data); x.putImageData(im, 0, 0); return c; };
    const b = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
    const out = {};
    if (g.canvas && g.canvas.width === S) out.albedo = g.canvas;
    else out.albedo = put(mk(), px => {
      for (let i = 0; i < N; i++) {
        if (g.C) { px[i * 4] = b(g.C[i * 3]); px[i * 4 + 1] = b(g.C[i * 3 + 1]); px[i * 4 + 2] = b(g.C[i * 3 + 2]); }
        else { const v = b(g.A[i]); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
        px[i * 4 + 3] = 255;
      }
    });
    // the bumps: the height's slope each way, as a normal map (+x along u, +y up the picture: three.js's)
    const nk = (d.nk || 0) * S / 256;
    if (nk > 0) {
      const H = g.H;
      out.normal = put(mk(), px => {
        for (let y = 0; y < S; y++) {
          const up = ((y - 1 + S) % S) * S, dn = ((y + 1) % S) * S, row = y * S;
          for (let x = 0; x < S; x++) {
            const l = (x - 1 + S) % S, r = (x + 1) % S, i = row + x;
            const nx = -(H[row + r] - H[row + l]) * nk, ny = (H[dn + x] - H[up + x]) * nk, L = Math.sqrt(nx * nx + ny * ny + 1);
            px[i * 4] = Math.round((nx / L * 0.5 + 0.5) * 255); px[i * 4 + 1] = Math.round((ny / L * 0.5 + 0.5) * 255);
            px[i * 4 + 2] = Math.round((1 / L * 0.5 + 0.5) * 255); px[i * 4 + 3] = 255;
          }
        }
      });
    }
    if (g.P) out.spec = put(mk(), px => { for (let i = 0; i < N; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = b(g.P[i]); px[i * 4 + 3] = 255; } });
    if (g.E) out.emis = put(mk(), px => { for (let i = 0; i < N; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = b(g.E[i]); px[i * 4 + 3] = 255; } });
    return out;
  }
};
