/* =====================================================================
   guis.js — a map's GUIs worked, as Roblox's (their ask, 2026-12-22:
   "fix the buttons not working well and the scrollingframe is also not
   working": till then instances.js only drew them). A TextButton or an
   ImageButton goes darker under the pointer and darker still pressed
   (AutoButtonColor), shows its HoverImage and its PressedImage, and is
   clicked; a ScrollingFrame scrolls by the wheel, by its bars and by a
   finger; a TextBox is typed in.
     The pointer is the cursor, or the middle of the screen while the
   mouse is locked: in first person you aim at a SurfaceGui's button and
   click. The buttons on the screen need the cursor: a button with Modal
   lets it out while it shows, as Roblox's, and Left Alt does too (mine:
   this game is played in first person, where Roblox's wouldn't let you).
     What a GUI takes doesn't reach the game: a press on a button doesn't
   shoot. Only an Active one takes it (buttons, text boxes and scrolling
   frames are, a Frame or a TextLabel isn't until you say so).
     Its picture and where everything is on it come from instances.js
   (instDraw's hits); emit is where a script would hear of it.
===================================================================== */

const GUI_BTNS = ['TextButton', 'ImageButton'];
const GUI_WORKS = GUI_BTNS.concat('TextBox', 'ScrollingFrame');
const GUI_NOTCH = 100;            // a notch of the wheel, in the GUI's own pixels
const GUI_FAR = 500;              // how far off a SurfaceGui still works (units; Roblox's MaxDistance: 1000 studs)
const GUI_PULL = 60;              // how far past its end a finger pulls a ScrollingFrame (ElasticBehavior)

/** is there anything in it to press, type in or scroll (or that takes a press: Active) */
function guiWorks(list) { return (list || []).some(o => o.on !== false && (GUI_WORKS.includes(o.c) || o.act || guiWorks(o.k))); }

const Guis = {
  st: new WeakMap(),        // a GUI object -> how it looks now: { h: the pointer's on it, p: pressed, ox, oy: pulled past its end }
  press: new Map(),         // 'm' (the mouse) or a finger's id -> what it's got hold of
  rolls: new Map(),         // a ScrollingFrame on the move -> { g, tx, ty (the wheel's: where to) or vx, vy (let go of by a finger) }
  over: null, overG: null, seen: new Set(),
  hand: false,              // (the pointer's on something of the map's a script wants clicked, a ClickDetector: rbx_game.js)
  alt: false, free: false, relock: false, told: null, out: false,
  typing: null,             // the TextBox being typed in: { g, o, el (a hidden text field: the keyboard, a phone's too), t }
  emit: null,               // (o, event, ...what): the scripts'
  rc: null, _hit: [],

  init() {
    this.rc = new THREE.Raycaster();
    this.rc.far = GUI_FAR;
    // (the mouse on the HUD or a menu, over the 3D view: not on the map's GUIs behind it)
    addEventListener('mousemove', e => { this.out = !Input.locked && e.target !== Input.canvas; });
    // (typing with a finger: a tap anywhere else ends it, on a touch button too (those don't ask down: mobile.js))
    addEventListener('pointerdown', e => {
      if (!this.typing || e.pointerType !== 'touch') return;
      const P = this.pick(this.layers(e.clientX - View.x, e.clientY - View.y));
      if (!(P && P.h.o === this.typing.o)) this.blur(false);
    }, true);
    addEventListener('keydown', e => {
      if (e.code !== 'AltLeft' || e.repeat || !this.on() || G.cam.mode !== 'fp' || Input.scheme !== 'mkb' || Chat.isTyping() || !this.onScreen() || Binds.of('AltLeft').length) return;
      e.preventDefault();
      this.alt = !this.alt;
    });
  },
  /** are they worked now: where you play (the lobby, the range, a match, a test in the Map Studio), no menu open */
  on() { return !G.uiOpen && (G.state === 'lobby' || G.state === 'range' || G.state === 'match' || (G.state === 'studio' && Studio.testing && !SdLive.free)); },
  /** a map (or a test) begins or ends: nothing held, nothing typed */
  reset() {
    if (this.typing) this.blur(false);
    this.press.clear(); this.rolls.clear(); this.seen.clear();
    this.over = this.overG = null; this.alt = false; this.told = null;
  },
  /** is there one on the screen to be worked (and so a reason to let the cursor out) */
  onScreen() { return Inst.screens.some(s => s.works); },
  modal() { return Inst.screens.some(s => s.modal); },

  // ---------------------------------------------------------------- what's under the pointer
  /** where the pointer is on the 3D view (View, core.js): the cursor, or the middle while the mouse is locked, or with a controller (its crosshair) */
  at() { return Input.locked || Input.scheme === 'pad' ? [View.w / 2, View.h / 2] : [Input.mouse.x, Input.mouse.y]; },
  /** the objects of a GUI (its hits) at a point in its own pixels, the front one first: not where they're cut off */
  under(hits, x, y) {
    const out = [];
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i], p = instBack(h.m, x, y), r = h.r;
      if (p[0] < r.x || p[0] >= r.x + r.w || p[1] < r.y || p[1] >= r.y + r.h) continue;
      let cut = false;
      for (let c = h.clip; c && !cut; c = c.up) { const q = instBack(c.m, x, y); cut = q[0] < c.r.x || q[0] >= c.r.x + c.r.w || q[1] < c.r.y || q[1] >= c.r.y + c.r.h; }
      if (!cut) out.push(h);
    }
    return out;
  },
  /** where (x, y) on the page is on GUI g, in its own pixels; null: off it. t: how far off it is */
  on2(g, x, y) {
    g = this.now(g);
    if (g.screen) { const z = View.scale; return { x: x / z - g.x0, y: y / z - g.y0, t: 0 }; }
    for (let m = g.m; m; m = m.parent) if (!m.visible) return null;
    const rc = this.rc, H = this._hit;
    rc.setFromCamera({ x: x / View.w * 2 - 1, y: 1 - y / View.h * 2 }, World.camera);
    rc.camera = World.camera;
    H.length = 0;
    g.m.updateWorldMatrix(true, false);
    g.m.raycast(rc, H);
    let best = null;
    for (const h of H) if (h.uv && (!best || h.distance < best.distance)) best = h;
    return best ? { x: best.uv.x * g.e.gw, y: (1 - best.uv.y) * g.e.gh, t: best.distance } : null;
  },
  /** the GUIs at (x, y) on the page with something there, the front one first: [{ g, x, y, hs }]. The screen's, then the
      map's, nearest first: not through a wall, nor through someone standing in front (you'd be shooting at them) */
  layers(x, y) {
    const out = [], S = Inst.screens;
    for (let i = S.length - 1; i >= 0; i--) { const p = this.on2(S[i], x, y), hs = this.under(S[i].hits, p.x, p.y); if (hs.length) out.push({ g: S[i], x: p.x, y: p.y, hs }); }
    if (!Inst.guis.length) return out;
    const near = [];
    for (const g of Inst.guis) { const p = this.on2(g, x, y); if (p) near.push({ g, x: p.x, y: p.y, t: p.t }); }
    near.sort((a, b) => (b.g.top ? 1 : 0) - (a.g.top ? 1 : 0) || a.t - b.t);
    let wall = -1;
    for (const n of near) {
      if (!n.g.top) {
        if (wall < 0) { const R = this.rc.ray; wall = Math.min(World.raycast(R.origin, R.direction, GUI_FAR), this.someone(R.origin, R.direction)); }
        if (wall < n.t - 0.08) break;
      }
      n.hs = this.under(n.g.e.hits, n.x, n.y);
      if (n.hs.length) out.push(n);
    }
    return out;
  },
  /** how far along a ray the first one alive (not you) is */
  someone(o, d) {
    let best = Infinity;
    const inv = v => (Math.abs(v) > 1e-9 ? 1 / v : 1e12), ix = inv(d.x), iy = inv(d.y), iz = inv(d.z);
    for (const a of G.agents) {
      if (!a.alive || a === G.player || a.netHidden) continue;
      let lo = 0, hi = best;
      for (const [p, i, a0, a1] of [[o.x, ix, a.pos.x - 0.58, a.pos.x + 0.58], [o.y, iy, a.pos.y, a.pos.y + (a.height || 2.6)], [o.z, iz, a.pos.z - 0.58, a.pos.z + 0.58]]) {
        const t1 = (a0 - p) * i, t2 = (a1 - p) * i;
        lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
      }
      if (lo <= hi && lo > 0) best = lo;
    }
    return best;
  },
  /** what a press there is on: the first Active one from the front, or the bar of a ScrollingFrame (over all that's in
      it): { g, x, y, h, bar }; null: nothing that takes it */
  pick(Ls) {
    for (const L of Ls) for (const h of L.hs) {
      for (let s = h; s; s = s.up) { const bar = this.barAt(s, L.x, L.y); if (bar) return { g: L.g, x: L.x, y: L.y, h: s, bar }; }
      if (h.o.act) return { g: L.g, x: L.x, y: L.y, h, bar: null };
    }
    return null;
  },
  barAt(h, x, y) {
    const B = h.bars;
    if (!B || !h.o.se) return null;
    const p = instBack(h.m, x, y), on = b => b && p[0] >= b.x - 2 && p[0] < b.x + b.w + 2 && p[1] >= b.y - 2 && p[1] < b.y + b.h + 2;
    return on(B.v) ? 'v' : on(B.h) ? 'h' : null;
  },
  /** the ScrollingFrame that would scroll here: this one, or the nearest it's in, with somewhere to go */
  scroller(h) {
    for (let s = h; s; s = s.up) if (s.bars && s.o.se && ((s.bars.mx > 0.5 && s.o.sdir !== 'y') || (s.bars.my > 0.5 && s.o.sdir !== 'x'))) return s;
    return null;
  },

  // ---------------------------------------------------------------- the look
  /** g as it's drawn now (a script may have had it built again since) */
  now(g) { return (g.screen ? Inst.screens : Inst.guis).find(x => x.gui === g.gui) || g; },
  dirty(g) { if (g.screen) Inst.screenDirty = true; else this.now(g).e.dirty = true; },
  mark(g, o, p) {
    const s = this.st.get(o) || {};
    let ch = false;
    for (const k in p) if ((s[k] || 0) !== (p[k] || 0)) { s[k] = p[k]; ch = true; }
    if (ch) { this.st.set(o, s); this.dirty(g); }
  },
  ev(o, name, ...a) { if (this.emit) this.emit(o, name, ...a); },

  // ---------------------------------------------------------------- pressed, let go
  /** a press at (x, y) (id: 'm' the mouse, or a finger; btn: the mouse's button). true: a GUI's, so not the game's */
  down(x, y, id, touch, btn) {
    if (!this.on()) return false;
    const P = this.pick(this.layers(x, y));
    if (this.typing && !(P && P.h.o === this.typing.o)) this.blur(false);
    if (!P) {
      if (!this.free) return false;
      this.alt = false;           // (the cursor let out by Alt, a press on the map: back to playing. That press doesn't shoot)
      return true;
    }
    const o = P.h.o, pr = { g: P.g, h: P.h, o, id, touch: !!touch, btn: btn || 0, x, y, x0: x, y0: y, kind: 'none', sc: null };
    this.press.set(id, pr);
    if (P.bar) {
      // (a bar: held by where it was caught; caught past its end, its middle goes there first)
      const b = P.h.bars[P.bar], q = instBack(P.h.m, P.x, P.y), V = P.bar === 'v', at = V ? q[1] : q[0], a = V ? b.ty : b.tx, n = V ? b.th : b.tw;
      pr.kind = 'bar'; pr.bar = P.bar; pr.off = at >= a && at < a + n ? at - a : n / 2;
      this.rolls.delete(o);
      this.hold(pr);
      return true;
    }
    if (GUI_BTNS.includes(o.c)) {
      if (o.ia !== false && btn !== 1) { pr.kind = 'btn'; this.mark(P.g, o, { p: true, h: true }); this.ev(o, btn === 2 ? 'MouseButton2Down' : 'MouseButton1Down', P.x, P.y); }
    } else if (o.c === 'TextBox') { pr.kind = 'text'; if (!touch) this.focus(P.g, o); }
    this.ev(o, 'InputBegan', btn === 2 ? 'MouseButton2' : touch ? 'Touch' : 'MouseButton1', P.x, P.y);
    if (touch) { pr.sc = this.scroller(P.h); if (pr.sc) { this.rolls.delete(pr.sc.o); pr.lx = x; pr.ly = y; pr.vx = pr.vy = 0; pr.lt = performance.now(); } }
    return true;
  },
  /** the pointer (a finger, the mouse) moved */
  move(x, y, id) {
    const pr = this.press.get(id);
    if (!pr) return false;
    pr.x = x; pr.y = y;
    if (pr.kind === 'bar') { this.hold(pr); return true; }
    if (pr.sc && pr.kind !== 'drag' && Math.hypot(x - pr.x0, y - pr.y0) > 9 * View.scale) {
      // (a finger that slides: the frame it's in goes with it, and the button under it isn't pressed after all)
      if (pr.kind === 'btn') this.mark(pr.g, pr.o, { p: false, h: false });
      pr.kind = 'drag'; pr.lx = x; pr.ly = y;
    }
    if (pr.kind === 'drag') this.pull(pr);
    return true;
  },
  up(x, y, id, cancel) {
    const pr = this.press.get(id);
    if (!pr) return false;
    this.press.delete(id);
    const o = pr.o;
    if (pr.kind === 'btn') {
      const P = cancel ? null : this.pick(this.layers(x, y)), on = !!P && !P.bar && P.h.o === o;
      this.mark(pr.g, o, { p: false, h: on && !pr.touch });
      if (on) {
        this.ev(o, pr.btn === 2 ? 'MouseButton2Up' : 'MouseButton1Up', P.x, P.y);
        this.ev(o, pr.btn === 2 ? 'MouseButton2Click' : 'MouseButton1Click');
        if (pr.btn !== 2) this.ev(o, 'Activated', pr.touch ? 'Touch' : 'MouseButton1', P.x, P.y);
      }
      if (on && pr.touch) this.ev(o, 'TouchTap', P.x, P.y);
    } else if (pr.kind === 'text' && pr.touch && !cancel) this.focus(pr.g, o);
    else if (pr.kind === 'drag') {
      const s = pr.sc.o, still = performance.now() - pr.lt > 90;
      this.rolls.set(s, { g: pr.g, o: s, vx: still ? 0 : pr.vx, vy: still ? 0 : pr.vy });
    }
    if (pr.touch && !cancel && (pr.kind === 'none' || pr.kind === 'text')) { const p = this.on2(pr.g, x, y); if (p) this.ev(o, 'TouchTap', p.x, p.y); }
    this.ev(o, 'InputEnded', pr.btn === 2 ? 'MouseButton2' : pr.touch ? 'Touch' : 'MouseButton1');
    return true;
  },

  // ---------------------------------------------------------------- scrolling
  /** where a ScrollingFrame is: its CanvasPosition, no further than it goes (h: its hit, as last drawn) */
  pos(h) { const o = h.o, B = h.bars; return [clamp(o.cvp[0], 0, B.mx), clamp(o.cvp[1], 0, B.my)]; },
  scrollTo(g, h, x, y) {
    const o = h.o, B = h.bars, nx = clamp(x, 0, B.mx), ny = clamp(y, 0, B.my);
    if (nx === o.cvp[0] && ny === o.cvp[1]) return;
    o.cvp = [nx, ny];
    this.dirty(g);
    this.ev(o, 'Changed', 'cvp');
  },
  hitOf(g, o) { g = this.now(g); return ((g.screen ? g.hits : g.e.hits) || []).find(h => h.o === o) || null; },
  /** a bar held: the frame goes where it's dragged */
  hold(pr) {
    const h = this.hitOf(pr.g, pr.o), p = this.on2(pr.g, pr.x, pr.y);
    if (!h || !h.bars || !p) return;
    const B = h.bars, V = pr.bar === 'v', b = B[pr.bar];
    if (!b) return;
    const q = instBack(h.m, p.x, p.y), at = V ? q[1] : q[0], from = V ? b.y : b.x, room = Math.max(1e-6, V ? b.h - b.th : b.w - b.tw), f = clamp((at - pr.off - from) / room, 0, 1), c = this.pos(h);
    this.scrollTo(pr.g, h, V ? c[0] : f * B.mx, V ? f * B.my : c[1]);
  },
  /** a finger dragging what's in one: with it, and past its end a little (ElasticBehavior), less the further */
  pull(pr) {
    const h = this.hitOf(pr.g, pr.sc.o), a = this.on2(pr.g, pr.lx, pr.ly), b = this.on2(pr.g, pr.x, pr.y);
    if (!h || !h.bars || !a || !b) return;
    const o = h.o, B = h.bars, p = instBack(h.m, a.x, a.y), q = instBack(h.m, b.x, b.y), now = performance.now(), dt = Math.max(1, now - pr.lt) / 1000;
    const dx = o.sdir === 'y' ? 0 : (p[0] - q[0]) / h.S, dy = o.sdir === 'x' ? 0 : (p[1] - q[1]) / h.S, c = this.pos(h), s = this.st.get(o) || {};
    pr.lx = pr.x; pr.ly = pr.y; pr.lt = now;
    pr.vx = pr.vx * 0.6 + dx / dt * 0.4; pr.vy = pr.vy * 0.6 + dy / dt * 0.4;
    const el = m => o.eb === 'al' || (o.eb === 'wl' && m > 0.5), over = (v, ov, d, m) => {
      const to = v + ov + d / (1 + Math.abs(ov) / GUI_PULL * 2);
      return [clamp(to, 0, m), el(m) ? clamp(to - clamp(to, 0, m), -GUI_PULL, GUI_PULL) : 0];
    };
    const X = over(c[0], s.ox || 0, dx, B.mx), Y = over(c[1], s.oy || 0, dy, B.my);
    this.scrollTo(pr.g, h, X[0], Y[0]);
    this.mark(pr.g, o, { ox: X[1], oy: Y[1] });
  },
  /** the wheel turned (dx, dy: notches): true if a ScrollingFrame under the pointer took it (and not your weapons, or the camera) */
  wheel(dx, dy) {
    if (!this.on() || this.out) return false;
    const [x, y] = this.at();
    for (const L of this.layers(x, y)) for (const h of L.hs) {
      const s = this.scroller(h);
      if (s) {
        const o = s.o, B = s.bars, c = this.pos(s), R = this.rolls.get(o), r = R && R.tx !== undefined ? R : { g: L.g, o, tx: c[0], ty: c[1] };
        // (one that only goes sideways: the wheel takes it sideways)
        const side = o.sdir === 'x' || !(B.my > 0.5), ddx = side ? dx + dy : dx, ddy = side ? 0 : dy;
        r.tx = clamp(r.tx + (o.sdir === 'y' ? 0 : ddx) * GUI_NOTCH, 0, B.mx); r.ty = clamp(r.ty + ddy * GUI_NOTCH, 0, B.my);
        this.rolls.set(o, r);
        return true;
      }
      if (h.o.act) return false;
    }
    return false;
  },
  /** the ones on the move, each frame: to where the wheel sent them, on from a finger's swipe, back from past their end */
  roll(dt) {
    for (const [o, r] of this.rolls) {
      const h = this.hitOf(r.g, o);
      if (!h || !h.bars) { this.rolls.delete(o); continue; }
      const c = this.pos(h), B = h.bars;
      if (r.tx !== undefined) {
        const k = 1 - Math.exp(-dt * 22), nx = c[0] + (r.tx - c[0]) * k, ny = c[1] + (r.ty - c[1]) * k, done = Math.abs(r.tx - nx) < 0.4 && Math.abs(r.ty - ny) < 0.4;
        this.scrollTo(r.g, h, done ? r.tx : nx, done ? r.ty : ny);
        if (done) this.rolls.delete(o);
        continue;
      }
      const s = this.st.get(o) || {}, f = Math.exp(-dt * 3.2), back = Math.exp(-dt * 14);
      let ox = (s.ox || 0) * back, oy = (s.oy || 0) * back;
      if (Math.abs(ox) < 0.4) ox = 0;
      if (Math.abs(oy) < 0.4) oy = 0;
      if (ox) r.vx = 0;
      if (oy) r.vy = 0;
      const nx = c[0] + r.vx * dt, ny = c[1] + r.vy * dt;
      if (nx <= 0 || nx >= B.mx) r.vx = 0;
      if (ny <= 0 || ny >= B.my) r.vy = 0;
      this.scrollTo(r.g, h, nx, ny);
      r.vx *= f; r.vy *= f;
      this.mark(r.g, o, { ox, oy });
      if (!ox && !oy && Math.hypot(r.vx, r.vy) < 8) this.rolls.delete(o);
    }
  },

  // ---------------------------------------------------------------- typing in a TextBox
  setText(g, o, t) {
    if (o.t === t) return;
    o.t = t; this.dirty(g);
    this.ev(o, 'Changed', 't');
  },
  /** typed in from now: a text field nobody sees has the keyboard (a phone brings its own up), the box shows what's in it */
  focus(g, o) {
    if (this.typing && this.typing.o === o) return;
    if (this.typing) this.blur(false);
    if (!o.te || o.ia === false) return;
    const el = document.createElement(o.ml ? 'textarea' : 'input');
    el.className = 'gui-type'; el.autocomplete = 'off'; el.spellcheck = false; el.maxLength = 1000;
    el.setAttribute('autocapitalize', 'off'); el.setAttribute('autocorrect', 'off');
    if (o.ctf) this.setText(g, o, '');
    el.value = o.t;
    document.body.appendChild(el);
    const T = this.typing = { g, o, el, t: performance.now(), a: 0, b: 0, on: true };
    const sel = () => { if (this.typing !== T) return; T.a = el.selectionStart; T.b = el.selectionEnd; T.t = performance.now(); T.on = true; this.dirty(g); };
    el.addEventListener('input', () => { this.setText(g, o, el.value); sel(); });
    el.addEventListener('keydown', e => {
      e.stopPropagation();          // (the game's keys: not while you type; the map's scripts are told of them, as taken)
      if (Input.ears && !e.repeat) Input.ears(e.code, true, true);
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !(o.ml && !e.ctrlKey)) { e.preventDefault(); this.blur(true); return; }
      if (e.code === 'Escape') { e.preventDefault(); this.blur(false); return; }
      setTimeout(sel, 0);
    });
    el.addEventListener('blur', () => { if (this.typing === T) this.blur(false); });
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
    sel();
    this.ev(o, 'Focused');
  },
  /** done typing (enter: with the Enter key) */
  blur(enter) {
    const T = this.typing;
    if (!T) return;
    this.typing = null;
    T.el.remove();
    this.dirty(T.g);
    this.ev(T.o, 'FocusLost', !!enter);
  },

  // ---------------------------------------------------------------- each frame (Inst.frame, before they're drawn)
  frame(dt) {
    const on = this.on();
    if (!on) {
      if (this.press.size || this.typing || this.over) { for (const pr of this.press.values()) if (pr.kind === 'btn') this.mark(pr.g, pr.o, { p: false, h: false }); this.press.clear(); if (this.typing) this.blur(false); }
    }
    const some = Inst.screens.length || Inst.guis.length;
    // (a bar held in the world while you turn: the middle of the screen moves along it)
    for (const pr of this.press.values()) if (!pr.touch) { const [x, y] = this.at(); pr.x = x; pr.y = y; if (pr.kind === 'bar') this.hold(pr); }
    if (this.rolls.size) this.roll(dt);
    // what the pointer's on
    let over = null, overG = null, Ls = null;
    if (on && some && Input.scheme !== 'touch' && !this.out) {
      const [x, y] = this.at();
      Ls = this.layers(x, y);
      out: for (const L of Ls) for (const h of L.hs) {
        if (GUI_BTNS.includes(h.o.c)) { if (h.o.ia !== false) { over = h.o; overG = L.g; } break out; }
        if (h.o.act) { if (h.o.c === 'TextBox') { over = h.o; overG = L.g; } break out; }
      }
    }
    const held = this.press.get('m');
    if (held && over !== held.o) over = overG = null;           // (one button held: the others don't light up on the way past)
    if (over !== this.over) {
      if (this.over) this.mark(this.overG, this.over, { h: false });
      if (over) this.mark(overG, over, { h: true });
      this.over = over; this.overG = overG;
    }
    if (this.emit) this.enters(Ls);
    // the text cursor blinks
    const T = this.typing;
    if (T) { const b = (performance.now() - T.t) % 1000 < 530; if (b !== T.on) { T.on = b; this.dirty(T.g); } }
    this.cursor(on);
  },
  /** MouseEnter, MouseLeave: every object under the pointer, in front or not (Roblox's) */
  enters(Ls) {
    const now = new Set();
    for (const L of Ls || []) for (const h of L.hs) now.add(h.o);
    for (const o of this.seen) if (!now.has(o)) this.ev(o, 'MouseLeave');
    for (const L of Ls || []) for (const h of L.hs) if (!this.seen.has(h.o)) this.ev(h.o, 'MouseEnter', L.x, L.y);
    this.seen = now;
  },
  /** the cursor let out (Modal, Alt) and taken back; a hand over a button */
  cursor(on) {
    const fp = on && G.cam.mode === 'fp' && Input.scheme === 'mkb', want = fp && ((this.alt && this.onScreen()) || this.modal());
    if (!fp) this.alt = false;
    if (want !== this.free) {
      this.free = want;
      if (want) { this.relock = Input.locked; if (Input.locked) Input.unlock(); }
      else { if (this.relock && fp && !Chat.isTyping() && !this.typing && !Input.locked) Input.lock(); this.relock = false; }
    }
    // (said once a map: how to get at them)
    if (fp && Input.locked && this.told !== World.def && this.onScreen() && !this.modal()) { this.told = World.def; Chat.system('Left Alt lets your mouse out, for the buttons on the screen (and back in).'); }
    const hand = this.hand && !this.over, c = !Input.locked && (this.over || hand) ? (this.over && this.over.c === 'TextBox' ? 'text' : 'pointer') : '';
    if (this._hand !== (hand && Input.locked)) { this._hand = hand && Input.locked; document.body.classList.toggle('cd-hand', this._hand); }          // (the mouse locked: a ring round the crosshair)
    if (this._cur !== c) { this._cur = c; if (Input.canvas) Input.canvas.style.cursor = c; }
  }
};
