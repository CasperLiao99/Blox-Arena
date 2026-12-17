/* =====================================================================
   dropdown.js — every dropdown in the game is ours, not the browser's
   (their ask, 2026-12-17: the Settings' FPS list came up as Windows' own
   white list with a blue bar). Any <select> put on the page is hidden and a
   button of ours drawn where it was, with the select's own classes, so it
   looks as it did; a click (or a tap, Enter, Space, an arrow key) opens our
   list under it (over it, when there's more room there): their panel, white
   rows, the one picked green with a tick, Sine Out in 0.14 s, the arrow
   turning over. The select is still what holds the value: picking sets it
   and fires its change event, and code setting its value shows on the button.
   ===================================================================== */
'use strict';

const DD_ROW = 30;            // a row's height (px; the CSS's .dd-o)
const DD_ROWS = 9;            // rows shown before the list scrolls
const DD_TICK = '<svg class="dd-ck" viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';
const DD_ARROW = '<svg class="dd-ar" viewBox="0 0 10 6"><path d="M0 0h10L5 6z"/></svg>';

const Dropdown = {
  open: null,                 // the one that's open: { sel, btn, rows (the options' indices, in order), hi (the row lit) }
  el: null,                   // the list (one, moved to whichever is open)

  init() {
    if (this.el) return;
    const P = HTMLSelectElement.prototype;
    this.dv = Object.getOwnPropertyDescriptor(P, 'value');
    this.di = Object.getOwnPropertyDescriptor(P, 'selectedIndex');
    // the list, in the page itself (zoomed with it: its place is worked out in the page's own pixels, place)
    const el = this.el = document.createElement('div');
    el.className = 'dd-list';
    el.setAttribute('role', 'listbox');
    document.body.appendChild(el);
    // (a press in it keeps the focus on the button; a click picks: a finger that scrolls it gives none)
    el.addEventListener('pointerdown', e => e.preventDefault());
    el.addEventListener('mousedown', e => e.preventDefault());
    el.addEventListener('click', e => {
      const r = e.target.closest('.dd-o');
      if (r && !r.classList.contains('dis')) this.pick(+r.dataset.i);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = e.target.closest('.dd-o');
      if (r && !r.classList.contains('dis') && this.open && this.open.hi !== +r.dataset.i) { this.light(+r.dataset.i, false); this.sfx('hover', 0.35); }
    });
    // every select there is now, and every one put in later (a menu drawn again, the Studio's panels)
    this.scan(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        for (const n of m.addedNodes) if (n.nodeType === 1) this.scan(n);
        for (const n of m.removedNodes) if (n.nodeType === 1 && n.tagName === 'SELECT' && n._dd && n._dd.btn.isConnected && !n.isConnected) n._dd.btn.remove();
      }
    }).observe(document.body, { childList: true, subtree: true });
    // shut by a press anywhere else, Esc, Tab, the window changing size or losing focus, or what it's in scrolling
    addEventListener('pointerdown', e => { const o = this.open; if (o && !el.contains(e.target) && !o.btn.contains(e.target)) this.close(); }, true);
    addEventListener('keydown', e => this.key(e), true);
    addEventListener('resize', () => this.close());
    addEventListener('blur', () => this.close());
    document.addEventListener('scroll', e => { if (this.open && e.target !== el && !el.contains(e.target)) this.close(); }, true);
  },
  /** a sound, where the game has them (the website doesn't) */
  sfx(k, v) { if (typeof Sfx !== 'undefined') Sfx.play(k, v); },
  scan(root) {
    if (root.tagName === 'SELECT') this.wrap(root);
    else if (root.querySelectorAll) for (const s of root.querySelectorAll('select')) this.wrap(s);
  },

  /** a select made ours: hidden, a button before it in its place */
  wrap(sel) {
    if (sel._dd || sel.multiple || sel.size > 1) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = (sel.className ? sel.className + ' ' : '') + 'dd-btn';
    if (sel.style.cssText) btn.style.cssText = sel.style.cssText;
    if (sel.title) btn.title = sel.title;
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.innerHTML = `<span class="dd-tw"><span class="dd-t"></span></span>${DD_ARROW}`;
    sel._dd = { btn, sized: '' };
    sel.classList.add('dd-hid');
    sel.before(btn);
    btn.addEventListener('click', () => { if (this.open && this.open.sel === sel) this.close(); else this.show(sel); });
    btn.addEventListener('keydown', e => {
      if (this.open) return;                        // (open: key)
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'F4') {
        e.preventDefault(); e.stopPropagation(); this.show(sel);
      }
    });
    // code setting its value: the button shows it (as the browser's would)
    const me = this;
    Object.defineProperty(sel, 'value', { configurable: true, get() { return me.dv.get.call(this); }, set(v) { me.dv.set.call(this, v); me.sync(this); } });
    Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return me.di.get.call(this); }, set(v) { me.di.set.call(this, v); me.sync(this); } });
    // its options changed, it turned on or off
    new MutationObserver(() => this.sync(sel)).observe(sel, { childList: true, subtree: true, attributes: true, characterData: true });
    this.sync(sel);
  },
  /** the button as the select is: its label, on or off, and as wide as its widest option (as the browser's) */
  sync(sel) {
    const d = sel._dd;
    if (!d) return;
    const o = sel.options[sel.selectedIndex], t = d.btn.querySelector('.dd-t');
    const txt = o ? o.textContent : '';
    if (t.textContent !== txt) t.textContent = txt;
    d.btn.disabled = sel.disabled;
    const all = [...sel.options].map(x => x.textContent).join('\n');
    if (all !== d.sized) {
      d.sized = all;
      const tw = d.btn.querySelector('.dd-tw');
      tw.querySelectorAll('.dd-sz').forEach(x => x.remove());
      for (const x of sel.options) { const s = document.createElement('span'); s.className = 'dd-sz'; s.textContent = x.textContent; tw.appendChild(s); }
    }
    if (this.open && this.open.sel === sel) this.draw();
  },

  /** open: the list drawn, placed by the button, the picked one lit and in view */
  show(sel) {
    if (sel.disabled) return;
    if (this.open) this.close(true);
    const btn = sel._dd.btn;
    this.open = { sel, btn, rows: [], hi: sel.selectedIndex };
    btn.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    this.draw();
    this.place();
    const el = this.el;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    this.inView(true);
    this.sfx('click', 0.45);
    // (gone from the page, or hidden, while open: shut)
    const watch = () => { if (!this.open || this.open.btn !== btn) return; if (!btn.isConnected || !btn.getClientRects().length) { this.close(); return; } requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  },
  draw() {
    const o = this.open, sel = o.sel;
    let h = '', last = null;
    o.rows = [];
    for (let i = 0; i < sel.options.length; i++) {
      const op = sel.options[i], g = op.parentElement && op.parentElement.tagName === 'OPTGROUP' ? op.parentElement : null;
      if (g !== last) { last = g; if (g) h += `<div class="dd-g">${escHtml(g.label)}</div>`; }
      if (op.hidden) continue;
      const dis = op.disabled || (g && g.disabled);
      o.rows.push(i);
      h += `<div class="dd-o${i === sel.selectedIndex ? ' on' : ''}${i === o.hi ? ' hi' : ''}${dis ? ' dis' : ''}" data-i="${i}" role="option"${i === sel.selectedIndex ? ' aria-selected="true"' : ''}>`
        + `<span>${escHtml(op.textContent)}</span>${DD_TICK}</div>`;
    }
    this.el.innerHTML = h;
  },
  /** under the button (over it, if there's more room there), as wide as it at the least, kept on the screen. (Rects are
      screen pixels; the page is zoomed (body's zoom: the game's UI scale), so the list's own are those over it) */
  place() {
    const o = this.open, el = this.el, z = parseFloat(getComputedStyle(document.body).zoom) || 1;
    const r = o.btn.getBoundingClientRect(), W = innerWidth / z, H = innerHeight / z;
    const bx = r.left / z, by = r.top / z, bw = r.width / z, bh = r.height / z;
    el.style.minWidth = Math.max(bw, 90) + 'px';
    el.style.maxHeight = 'none';
    const want = Math.min(el.scrollHeight, DD_ROWS * DD_ROW + 12);
    const below = H - (by + bh) - 10, above = by - 10, up = want > below && above > below;
    const h = Math.max(DD_ROW + 12, Math.min(want, up ? above : below));
    el.style.maxHeight = h + 'px';
    el.classList.toggle('up', up);
    el.style.left = Math.max(8, Math.min(W - el.offsetWidth - 8, bx)) + 'px';
    el.style.top = (up ? by - 4 - h : by + bh + 4) + 'px';
  },
  /** the lit row in view (first: the picked one in the middle) */
  inView(mid) {
    const r = this.el.querySelector('.dd-o.hi');
    if (!r) return;
    const el = this.el, top = r.offsetTop, bot = top + r.offsetHeight;
    if (mid) el.scrollTop = top - (el.clientHeight - r.offsetHeight) / 2;
    else if (top < el.scrollTop + 4) el.scrollTop = top - 4;
    else if (bot > el.scrollTop + el.clientHeight - 4) el.scrollTop = bot - el.clientHeight + 4;
  },
  light(i, scroll) {
    const o = this.open;
    if (!o) return;
    o.hi = i;
    for (const r of this.el.querySelectorAll('.dd-o')) r.classList.toggle('hi', +r.dataset.i === i);
    if (scroll) this.inView(false);
  },
  /** picked: the select set (the button follows: its value's setter), its input and change fired, shut */
  pick(i) {
    const o = this.open;
    if (!o) return;
    const sel = o.sel, was = sel.selectedIndex;
    this.close();
    sel.selectedIndex = i;
    this.sfx('click', 0.55);
    if (i !== was) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    sel._dd.btn.focus({ preventScroll: true });
  },
  close(quick) {
    const o = this.open;
    if (!o) return;
    this.open = null;
    o.btn.classList.remove('open');
    o.btn.setAttribute('aria-expanded', 'false');
    this.el.classList.remove('in');
    if (quick) this.el.classList.add('quick'), void this.el.offsetWidth, this.el.classList.remove('quick');
  },
  /** keys while it's open: up and down (Home, End, Page Up and Down), Enter or Space picks, Esc or Tab shuts, a letter
      goes to the next one starting with it. The game's own keys (Esc shutting the menu) never see them */
  key(e) {
    const o = this.open;
    if (!o) return;
    const rows = o.rows.filter(i => { const op = o.sel.options[i]; return op && !op.disabled && !(op.parentElement.tagName === 'OPTGROUP' && op.parentElement.disabled); });
    if (!rows.length) { if (e.key === 'Escape') { this.close(); e.preventDefault(); e.stopImmediatePropagation(); } return; }
    let at = rows.indexOf(o.hi);
    const go = n => { at = Math.max(0, Math.min(rows.length - 1, n)); this.light(rows[at], true); };
    switch (e.key) {
      case 'ArrowDown': go(at < 0 ? 0 : at + 1); break;
      case 'ArrowUp': go(at < 0 ? rows.length - 1 : at - 1); break;
      case 'Home': go(0); break;
      case 'End': go(rows.length - 1); break;
      case 'PageDown': go(at + DD_ROWS - 1); break;
      case 'PageUp': go(at - DD_ROWS + 1); break;
      case 'Enter': case ' ': if (at >= 0) this.pick(rows[at]); else this.close(); break;
      case 'Escape': this.close(); o.btn.focus({ preventScroll: true }); break;
      case 'Tab': this.close(); return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const now = performance.now();
          this.typed = (now - (this.typedT || 0) < 700 ? this.typed || '' : '') + e.key.toLowerCase();
          this.typedT = now;
          const n = rows.length, from = this.typed.length > 1 ? Math.max(at, 0) : at + 1;
          for (let k = 0; k < n; k++) {
            const j = (from + k + n) % n;
            if (o.sel.options[rows[j]].textContent.trim().toLowerCase().startsWith(this.typed)) { go(j); break; }
          }
          break;
        }
        return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }
};

/** text made safe for the page (this file is loaded on its own too: no escapeHtml) */
function escHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

if (document.body) Dropdown.init(); else addEventListener('DOMContentLoaded', () => Dropdown.init());
