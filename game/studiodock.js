/* =====================================================================
   studiodock.js — the Map Studio's windows, as Roblox Studio's (their ask,
   2026-12-17: "the studio's UI typesetting the same as roblox studio and
   editable UI like roblox studio"). Each panel (Explorer, Properties,
   Toolbox, Output, Team Create, Map History) sits in the left or right
   side, the bottom, or floats over the 3D view. Drag a panel's tab:
   onto another panel (a tab beside it), onto its top or bottom part (a
   window above or under it; the bottom's: left or right of it), to the
   left, right or bottom edge (a window on that side), or anywhere else
   (floating there, moved by its title, sized by its corner). The sides,
   the bottom and the windows in them are sized by dragging their edges;
   × closes a panel and the View tab opens it again, where it was. The
   layout is kept for next time, in this browser.
   ===================================================================== */
'use strict';

const SDK_KEY = 'wr.sdDock.v1';
const SDK_SIZE = { L: 260, R: 300, B: 160 };       // a side's width (the bottom's height) when it's first used
const SDK_MIN = { side: 170, bottom: 80, stack: 64, fw: 200, fh: 140 };
const SDK_EDGE = 40;                               // how near the edge counts as onto that side (px)

const SdDock = {
  root: null, panels: null, def: null, L: null, drag: null,

  /** host: what it goes in; panels: { id: { n (its title), el (its body) } }; def: the layout it starts with */
  init(host, panels, def) {
    this.panels = panels; this.def = def;
    this.L = this.load() || this.copy(def);
    this.fix();
    const r = this.root = document.createElement('div');
    r.className = 'sdk';
    host.appendChild(r);
    const ov = this.over = document.createElement('div');
    ov.className = 'sdk-drop hidden';
    host.appendChild(ov);
    const gh = this.ghost = document.createElement('div');
    gh.className = 'sdk-ghost hidden';
    host.appendChild(gh);
    r.addEventListener('pointerdown', e => this.down(e));
    // (something in a panel that's come in (a Team Create row, a chat line) stays in: a panel moved to another window
    // is taken out and put back, which would start its animation again)
    r.addEventListener('animationend', e => { if (e.target !== r && e.target.classList) e.target.classList.add('was'); });
    this.onMove = e => this.move(e);
    this.onUp = e => this.up(e);
    this.shown = null;
    this.render();
  },
  copy(o) { return JSON.parse(JSON.stringify(o)); },
  load() { try { const l = JSON.parse(localStorage.getItem(SDK_KEY)); return l && l.L && l.R && l.B && Array.isArray(l.F) ? l : null; } catch (e) { return null; } },
  save() { try { localStorage.setItem(SDK_KEY, JSON.stringify(this.L)); } catch (e) { /* (private mode: it's for this time only) */ } },
  /** every panel in one place: one gone missing back where it starts, one not ours taken out */
  fix() {
    const L = this.L, seen = new Set();
    L.off = Array.isArray(L.off) ? L.off : []; L.last = L.last || {};
    const keep = list => list.filter(id => this.panels[id] && !seen.has(id) && seen.add(id));
    for (const c of ['L', 'R', 'B']) {
      L[c].s = (L[c].s || []).map(st => { st.t = keep(st.t || []); if (!st.t.includes(st.a)) st.a = st.t[0]; return st; }).filter(st => st.t.length);
      this.refit(L[c]);
    }
    L.F = L.F.map(f => { f.t = keep(f.t || []); if (!f.t.includes(f.a)) f.a = f.t[0]; return f; }).filter(f => f.t.length);
    L.off = keep(L.off);
    for (const id of Object.keys(this.panels)) if (!seen.has(id)) this.place(id, this.where(this.def, id));
  },
  /** where a layout has a panel: { c: 'L' | 'R' | 'B', i (its window), f: a float's rect } or { off: true } */
  where(l, id) {
    for (const c of ['L', 'R', 'B']) { const i = l[c].s.findIndex(st => st.t.includes(id)); if (i >= 0) return { c, i }; }
    const f = l.F.find(x => x.t.includes(id));
    if (f) return { f: { x: f.x, y: f.y, w: f.w, h: f.h } };
    return { off: true };
  },
  /** a panel put somewhere (where: as where() gives): a tab in that window, or a new one */
  place(id, w) {
    const L = this.L;
    if (!w || w.off) { if (!L.off.includes(id)) L.off.push(id); return; }
    if (w.f) { L.F.push({ t: [id], a: id, x: w.f.x, y: w.f.y, w: w.f.w, h: w.f.h }); return; }
    const col = L[w.c];
    if (!col.s.length && !col.w && !col.h) col[w.c === 'B' ? 'h' : 'w'] = SDK_SIZE[w.c];
    const st = col.s[w.i];
    if (st) { st.t.push(id); st.a = id; }
    else { col.s.push({ t: [id], a: id, f: 1 }); this.refit(col); }
  },
  /** a side's windows' shares of it, adding up to 1 */
  refit(col) {
    const n = col.s.length, sum = col.s.reduce((t, st) => t + (st.f > 0 ? st.f : 0), 0);
    for (const st of col.s) st.f = sum > 0 && st.f > 0 ? st.f / sum : 1 / n;
  },
  /** a panel out of wherever it is (remembered there, for View to put it back) */
  take(id) {
    const L = this.L;
    const w = this.where(L, id);
    if (!w.off) L.last[id] = w;
    for (const c of ['L', 'R', 'B']) {
      const col = L[c];
      for (let i = 0; i < col.s.length; i++) {
        const st = col.s[i], j = st.t.indexOf(id);
        if (j < 0) continue;
        st.t.splice(j, 1);
        if (st.a === id) st.a = st.t[Math.max(0, j - 1)];
        if (!st.t.length) { col.s.splice(i, 1); this.refit(col); }
        return;
      }
    }
    for (let i = 0; i < L.F.length; i++) {
      const f = L.F[i], j = f.t.indexOf(id);
      if (j < 0) continue;
      f.t.splice(j, 1);
      if (f.a === id) f.a = f.t[0];
      if (!f.t.length) L.F.splice(i, 1);
      return;
    }
    const k = L.off.indexOf(id);
    if (k >= 0) L.off.splice(k, 1);
  },
  isOpen(id) { return !this.L.off.includes(id); },
  /** View's: shut it, or open it again where it was (its window's tab on top) */
  toggle(id) { if (this.isOpen(id)) this.close(id); else this.open(id); },
  close(id) { this.take(id); if (!this.L.off.includes(id)) this.L.off.push(id); this.changed(); },
  open(id) {
    if (this.isOpen(id)) { this.front(id); return; }
    this.take(id);
    let w = this.L.last[id];
    if (!w || w.off) w = this.where(this.def, id);
    if (w.off) w = { f: { x: 420, y: 60, w: 320, h: 360 } };       // (one that starts shut: floating, over the 3D view)
    this.place(id, w);
    this.changed();
  },
  /** its tab the one showing (a floating one's window on top) */
  front(id) {
    const L = this.L;
    for (const c of ['L', 'R', 'B']) for (const st of L[c].s) if (st.t.includes(id)) st.a = id;
    const f = L.F.find(x => x.t.includes(id));
    if (f) { f.a = id; f.z = this.topZ(); }
    this.changed();
  },
  topZ() { return 1 + this.L.F.reduce((m, f) => Math.max(m, f.z || 0), 0); },
  reset() { this.L = this.copy(this.def); this.fix(); this.changed(); },
  changed() { this.save(); this.render(); if (this.onChange) this.onChange(); },

  // ---------------------------------------------------------------- drawn
  render() {
    const r = this.root, L = this.L;
    // (the windows come in when the Studio opens; drawn again after that (a drop, a tab, View, File) they're just
    // there, only a panel that wasn't showing comes in (their ask, 2026-12-18: each "refreshed the whole page"))
    const was = this.shown, now = new Set();
    if (was) r.classList.add('calm');
    else { r.classList.remove('calm'); clearTimeout(this.calmT); this.calmT = setTimeout(() => r.classList.add('calm'), 600); }
    // (the panels' own bodies move, not drawn again; where they were scrolled to comes with them)
    const scroll = new Map();
    for (const p of Object.values(this.panels)) for (const s of p.el.querySelectorAll('[data-keep-scroll]')) scroll.set(s, s.scrollTop);
    for (const p of Object.values(this.panels)) p.el.remove();
    r.innerHTML = '';
    const lw = L.L.s.length ? L.L.w : 0, rw = L.R.s.length ? L.R.w : 0, bh = L.B.s.length ? L.B.h : 0;
    // (on the page: the chat and the touch buttons keep beside them too)
    const bs = document.body.style;
    bs.setProperty('--sd-lw', lw + 'px'); bs.setProperty('--sd-rw', rw + 'px'); bs.setProperty('--sd-bh', bh + 'px');
    for (const c of ['L', 'R', 'B']) {
      const col = L[c];
      if (!col.s.length) continue;
      const box = document.createElement('div');
      box.className = 'sdk-col ' + c;
      col.s.forEach((st, i) => {
        if (i) { const z = document.createElement('i'); z.className = 'sdk-sz st'; z.dataset.c = c; z.dataset.i = i; box.appendChild(z); }
        const el = this.stack(st, c, i);
        el.style.flex = `${st.f} 1 0`;
        if (was && !was.has(st.a)) el.classList.add('new');
        now.add(st.a);
        box.appendChild(el);
      });
      const e = document.createElement('i');
      e.className = 'sdk-sz edge'; e.dataset.c = c;
      box.appendChild(e);
      r.appendChild(box);
    }
    L.F.forEach((f, i) => {
      const el = this.stack(f, 'F', i);
      el.classList.add('sdk-fl');
      Object.assign(el.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px', zIndex: 10 + (f.z || 0) });
      const g = document.createElement('i'); g.className = 'sdk-grip'; g.dataset.i = i;
      el.appendChild(g);
      if (was && !was.has(f.a)) el.classList.add('new');
      now.add(f.a);
      r.appendChild(el);
    });
    this.shown = now;
    for (const [s, top] of scroll) s.scrollTop = top;
    this.clampFloats();
  },
  /** a window: its tabs (each with its ×), the one showing's body */
  stack(st, c, i) {
    const el = document.createElement('div');
    el.className = 'sdk-st';
    el.dataset.c = c; el.dataset.i = i;
    const tb = document.createElement('div');
    tb.className = 'sdk-tb';
    tb.innerHTML = st.t.map(id => `<span class="sdk-tab${id === st.a ? ' on' : ''}" data-p="${id}"><span>${escapeHtml(this.panels[id].n)}</span>`
      + `<button class="sdk-x" data-x="${id}" title="Close ${escapeHtml(this.panels[id].n)} (View opens it again)">×</button></span>`).join('');
    el.appendChild(tb);
    const bd = document.createElement('div');
    bd.className = 'sdk-bd';
    bd.appendChild(this.panels[st.a].el);
    el.appendChild(bd);
    return el;
  },
  /** a floating window kept where it can be got at (the screen grew smaller, a phone turned) */
  clampFloats() {
    const W = this.root.clientWidth, H = this.root.clientHeight;
    if (!W || !H) return;
    for (const [i, f] of this.L.F.entries()) {
      f.w = Math.min(f.w, W); f.h = Math.min(f.h, H);
      f.x = Math.max(0, Math.min(W - 60, f.x)); f.y = Math.max(0, Math.min(H - 30, f.y));
      const el = this.root.querySelector(`.sdk-fl[data-i="${i}"]`);
      if (el) Object.assign(el.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' });
    }
  },

  // ---------------------------------------------------------------- dragged
  /** the page's own pixels (it's zoomed: the game's UI scale) from a pointer's, in the docks' frame */
  at(e) {
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1, r = this.root.getBoundingClientRect();
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z, W: r.width / z, H: r.height / z };
  },
  down(e) {
    if (e.button > 0) return;
    const t = e.target;
    const x = t.closest('.sdk-x');
    if (x) { e.preventDefault(); this.close(x.dataset.x); Sfx.play('click', 0.4); return; }
    const sz = t.closest('.sdk-sz'), grip = t.closest('.sdk-grip'), tab = t.closest('.sdk-tab'), bar = t.closest('.sdk-tb');
    const fl = t.closest('.sdk-fl');
    if (fl) {
      // (a press in a floating window: it comes to the front)
      const f = this.L.F[+fl.dataset.i];
      if (f && (f.z || 0) < this.topZ() - 1) { f.z = this.topZ(); fl.style.zIndex = 10 + f.z; this.save(); }
    }
    let d = null;
    const p = this.at(e);
    if (sz) d = { k: sz.classList.contains('edge') ? 'edge' : 'split', c: sz.dataset.c, i: +sz.dataset.i };
    else if (grip) d = { k: 'grip', i: +grip.dataset.i, f: this.copy(this.L.F[+grip.dataset.i]) };
    else if (tab) d = { k: 'tab', id: tab.dataset.p, pend: true };
    else if (bar && fl) d = { k: 'fmove', i: +fl.dataset.i, f: this.copy(this.L.F[+fl.dataset.i]) };
    if (!d) return;
    e.preventDefault();
    d.x0 = p.x; d.y0 = p.y; d.pid = e.pointerId;
    if (d.k === 'split') {
      const box = sz.parentElement, sts = [...box.querySelectorAll(':scope > .sdk-st')];
      const a = sts[d.i - 1].getBoundingClientRect(), b = sts[d.i].getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1;
      d.ha = (d.k === 'split' && d.c === 'B' ? a.width : a.height) / z; d.hb = (d.c === 'B' ? b.width : b.height) / z;
      const col = this.L[d.c]; d.fa = col.s[d.i - 1].f; d.fb = col.s[d.i].f;
    }
    if (d.k === 'edge') d.w0 = d.c === 'B' ? this.L.B.h : this.L[d.c].w;
    this.drag = d;
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    document.body.classList.add('sdk-busy');
  },
  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    const p = this.at(e), dx = p.x - d.x0, dy = p.y - d.y0, L = this.L;
    if (d.k === 'edge') {
      const max = d.c === 'B' ? p.H * 0.7 : p.W * 0.45;
      const v = Math.round(Math.max(d.c === 'B' ? SDK_MIN.bottom : SDK_MIN.side, Math.min(max, d.w0 + (d.c === 'L' ? dx : d.c === 'R' ? -dx : -dy))));
      if (d.c === 'B') L.B.h = v; else L[d.c].w = v;
      document.body.style.setProperty(d.c === 'L' ? '--sd-lw' : d.c === 'R' ? '--sd-rw' : '--sd-bh', v + 'px');
      return;
    }
    if (d.k === 'split') {
      const sum = d.ha + d.hb, a = Math.max(SDK_MIN.stack, Math.min(sum - SDK_MIN.stack, d.ha + (d.c === 'B' ? dx : dy)));
      const col = L[d.c], fs = d.fa + d.fb;
      col.s[d.i - 1].f = fs * a / sum; col.s[d.i].f = fs * (sum - a) / sum;
      const sts = this.root.querySelectorAll(`.sdk-col.${d.c} > .sdk-st`);
      sts[d.i - 1].style.flex = `${col.s[d.i - 1].f} 1 0`; sts[d.i].style.flex = `${col.s[d.i].f} 1 0`;
      return;
    }
    if (d.k === 'grip' || d.k === 'fmove') {
      const f = L.F[d.i];
      if (d.k === 'grip') { f.w = Math.round(Math.max(SDK_MIN.fw, d.f.w + dx)); f.h = Math.round(Math.max(SDK_MIN.fh, d.f.h + dy)); }
      else { f.x = Math.round(d.f.x + dx); f.y = Math.round(d.f.y + dy); }
      this.clampFloats();
      return;
    }
    // a tab: once it's moved a little, it's being dragged; where it would go shown as it goes
    if (d.pend) {
      if (Math.hypot(dx, dy) < 6) return;
      d.pend = false;
      this.ghost.textContent = this.panels[d.id].n;
      this.ghost.classList.remove('hidden');
    }
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1, hr = this.root.parentElement.getBoundingClientRect(), rr = this.root.getBoundingClientRect();
    const ox = (rr.left - hr.left) / z, oy = (rr.top - hr.top) / z;
    this.ghost.style.left = (ox + p.x + 12) + 'px'; this.ghost.style.top = (oy + p.y + 10) + 'px';
    const t = d.to = this.target(e, p);
    const box = t.rect;
    if (box) { this.over.classList.remove('hidden'); Object.assign(this.over.style, { left: ox + box.x + 'px', top: oy + box.y + 'px', width: box.w + 'px', height: box.h + 'px' }); }
    else this.over.classList.add('hidden');
  },
  /** where a dragged tab would go, the pointer here: and the box it would take (the docks' frame) */
  target(e, p) {
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1, rr = this.root.getBoundingClientRect();
    const rel = r => ({ x: (r.left - rr.left) / z, y: (r.top - rr.top) / z, w: r.width / z, h: r.height / z });
    this.ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    this.ghost.style.display = '';
    const st = under && under.closest && under.closest('.sdk-st');
    if (st && this.root.contains(st)) {
      const c = st.dataset.c, i = +st.dataset.i, b = rel(st.getBoundingClientRect()), tb = st.querySelector('.sdk-tb').getBoundingClientRect();
      const inBar = e.clientY <= tb.bottom;
      const fy = (p.y - b.y) / b.h, fx = (p.x - b.x) / b.w;
      if (!inBar && c !== 'F') {
        if (c === 'B') {
          if (fx < 0.28) return { k: 'beside', c, i, after: false, rect: { x: b.x, y: b.y, w: b.w / 2, h: b.h } };
          if (fx > 0.72) return { k: 'beside', c, i, after: true, rect: { x: b.x + b.w / 2, y: b.y, w: b.w / 2, h: b.h } };
        } else {
          if (fy < 0.28) return { k: 'beside', c, i, after: false, rect: { x: b.x, y: b.y, w: b.w, h: b.h / 2 } };
          if (fy > 0.72) return { k: 'beside', c, i, after: true, rect: { x: b.x, y: b.y + b.h / 2, w: b.w, h: b.h / 2 } };
        }
      }
      return { k: 'tab', c, i, rect: b };
    }
    if (p.x < SDK_EDGE) return { k: 'side', c: 'L', rect: { x: 0, y: 0, w: this.L.L.s.length ? this.L.L.w : SDK_SIZE.L, h: p.H } };
    if (p.x > p.W - SDK_EDGE) { const w = this.L.R.s.length ? this.L.R.w : SDK_SIZE.R; return { k: 'side', c: 'R', rect: { x: p.W - w, y: 0, w, h: p.H } }; }
    if (p.y > p.H - SDK_EDGE) {
      const lw = this.L.L.s.length ? this.L.L.w : 0, rw = this.L.R.s.length ? this.L.R.w : 0, h = this.L.B.s.length ? this.L.B.h : SDK_SIZE.B;
      return { k: 'side', c: 'B', rect: { x: lw, y: p.H - h, w: p.W - lw - rw, h } };
    }
    const w = 300, h = 340;
    return { k: 'float', rect: { x: Math.max(0, Math.min(p.W - w, p.x - 40)), y: Math.max(0, Math.min(p.H - h, p.y - 14)), w, h } };
  },
  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    this.drag = null;
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onUp);
    document.body.classList.remove('sdk-busy');
    this.over.classList.add('hidden'); this.ghost.classList.add('hidden');
    if (d.k === 'tab' && d.pend) { this.front(d.id); Sfx.play('click', 0.35); return; }     // (a click: its tab the one showing)
    if (d.k === 'tab' && d.to && e.type === 'pointerup') { this.drop(d.id, d.to); Sfx.play('click', 0.45); return; }
    // (a side or a window sized, a floating one moved: it's already where it was dragged to, only kept)
    if (d.k !== 'tab') this.save();
  },
  /** a dragged tab let go where target() said */
  drop(id, t) {
    const L = this.L;
    // (the window it was dropped on, kept by itself: taking the tab out first can move the windows after it up one)
    const ref = t.c === 'F' ? L.F[t.i] : t.c ? L[t.c].s[t.i] : null;
    // (onto its own window, or beside it while it's alone in it: nothing to do)
    if (ref && ref.t.includes(id) && (t.k === 'tab' || ref.t.length === 1)) { this.front(id); return; }
    this.take(id);
    if (t.k === 'float') L.F.push({ t: [id], a: id, x: Math.round(t.rect.x), y: Math.round(t.rect.y), w: t.rect.w, h: t.rect.h, z: this.topZ() });
    else if (t.k === 'side') {
      const col = L[t.c];
      if (!col.s.length) { col[t.c === 'B' ? 'h' : 'w'] = col[t.c === 'B' ? 'h' : 'w'] || SDK_SIZE[t.c]; col.s.push({ t: [id], a: id, f: 1 }); }
      else { const n = col.s.length; for (const s of col.s) s.f *= n / (n + 1); col.s.push({ t: [id], a: id, f: 1 / (n + 1) }); }
      this.refit(col);
    } else if (t.c === 'F') {
      if (L.F.includes(ref)) { ref.t.push(id); ref.a = id; ref.z = this.topZ(); } else L.F.push({ t: [id], a: id, x: 300, y: 60, w: 300, h: 340, z: this.topZ() });
    } else {
      const col = L[t.c], j = col.s.indexOf(ref);
      if (t.k === 'tab' && j >= 0) { ref.t.push(id); ref.a = id; }
      else if (j >= 0) {
        const half = ref.f / 2;
        ref.f = half;
        col.s.splice(t.after ? j + 1 : j, 0, { t: [id], a: id, f: half });
      } else col.s.push({ t: [id], a: id, f: 1 / (col.s.length + 1) });
      this.refit(col);
    }
    this.changed();
  }
};
