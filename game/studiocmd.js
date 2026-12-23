/* =====================================================================
   studiocmd.js — the Map Studio's Command Bar (their ask, 2026-12-22: "and
   also add a command bar like roblox studio after the new local script
   script and module script done"): Lua typed along the foot of the Studio
   and run on the map while you edit it; all that a command changes is one
   Undo. What it runs on: rbx_edit.js.
     As Roblox Studio's: two lines high, up to ten as more's typed; Enter is a
   new line, Ctrl+Enter (or Run) runs it, and it stays there (their ask,
   2026-12-23: "run a command shouldnt remove the texts in the command
   bar"); Up and Down go through the
   commands before (from one with more lines: Ctrl+Up, Ctrl+Down); History
   has the last ten of them and those you've saved (Ctrl+B); Ctrl+9 comes here
   from anywhere, Ctrl+K clears Output. The typing is the script editor's
   (studiocode.js): its colours, its hints, its keys.
     The commands and how it's set are kept in this browser (localStorage).
   ===================================================================== */
'use strict';

const SCB_MIN = 2, SCB_MAX = 10, SCB_TALL = 24;          // lines: at least, as it grows by itself, as tall as it's dragged
const SCB_LAST = 10, SCB_KEEP = 200, SCB_LONG = 50000;   // commands before, saved ones; letters: longer ones aren't remembered

const SdCmd = Object.setPrototypeOf({
  tabs: [], cur: null, cm: null, plain: null, el: null, pal: null, find: null,
  S: null,                  // { open, ret (Enter runs it), size, min (lines, as it's been dragged), last: [the commands before, newest first], kept: [saved] }
  ran: false,               // what's in it is what was run last, nothing typed since: Ctrl+Z is the map's (what it did)
  hi: -1, draft: '',        // where in S.last Up and Down are (-1: what's being typed: draft)
  pop: null,                // the History list, open: { el, tab: 'last' | 'kept', l: [the commands in it], i }
  busy: false, want: false, waking: false, zs: 0, seenT: 0,

  // ---------------------------------------------------------------- its place: along the foot, under the panels
  make() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem('wr.sdCmd')); } catch (e) { /* (private mode) */ }
    s = s && typeof s === 'object' ? s : {};
    const l = (x, n) => (Array.isArray(x) ? x.filter(t => typeof t === 'string' && t.trim()).slice(0, n) : []);
    // (on a phone it's shut till it's opened: View)
    this.S = { open: typeof s.open === 'boolean' ? s.open : Input.scheme !== 'touch', ret: !!s.ret, size: clamp(+s.size || 14, 8, 40), min: clamp(Math.round(+s.min) || SCB_MIN, SCB_MIN, SCB_TALL), last: l(s.last, SCB_LAST), kept: l(s.kept, SCB_KEEP) };
    this.cur = this.cm = this.plain = this.pop = null; this.hi = -1; this.draft = ''; this.busy = this.want = this.waking = this.ran = false; this.zs = 0;
    const el = this.el = document.createElement('div'), B = (k, ic, title, more) => `<button data-c="${k}" title="${title}" aria-label="${title}"${more || ''}>${sduSvg(ic)}`;
    el.className = 'sd-cmd';
    el.innerHTML = '<i class="sd-cmd-sz"></i><i class="sd-cmd-g" title="Drag: taller or shorter. Double-click: two lines again"></i>'
      + '<div class="sc-host"><div class="sd-cmd-ph"><b>1</b><span>Run a command</span></div></div>'
      + `<div class="sd-cmd-bt">${B('stop', 'stop', 'Stop what commands have left running', ' class="stop hidden"')}</button>${B('keep', 'mark', 'Save this command (Ctrl+B)')}</button>${B('hist', 'hist', 'History: the commands before, and saved ones')}</button>${B('run', 'play', 'Run (Ctrl+Enter)', ' class="run"')}<span>Run</span></button></div>`;
    StudioUI.el.appendChild(el);
    // (its buttons leave the keyboard where it is: in the text)
    el.querySelector('.sd-cmd-bt').addEventListener('mousedown', e => e.preventDefault());
    el.querySelector('.sd-cmd-bt').addEventListener('click', e => { const b = e.target.closest('button'), k = b && b.dataset.c; if (k === 'run') this.go(); else if (k === 'keep') this.keep(); else if (k === 'hist') this.menu(this.pop ? null : 'last'); else if (k === 'stop') this.halt(); });
    el.querySelector('.sc-host').addEventListener('pointerdown', () => { if (!this.cm) this.wake(true); });
    for (const g of el.querySelectorAll('.sd-cmd-sz, .sd-cmd-g')) { g.addEventListener('pointerdown', e => this.pull(e, g)); g.addEventListener('dblclick', () => { this.S.min = SCB_MIN; this.store(); this.fit(); }); }
    if (!this.off) { this.off = true; addEventListener('pointerdown', e => { if (this.pop && !e.target.closest('.sd-cmd-pop, [data-c="hist"]')) this.menu(null); }, true); }
    this.font(); this.fit();
    // (CodeMirror and the language: once the Studio's up, so they're there when it's clicked)
    if (this.S.open) setTimeout(() => { if (this.el === el) this.wake(); }, 1200);
  },
  /** out of the Studio */
  leave() { RbxEdit.close(); this.el = this.cm = this.plain = this.cur = this.pop = null; document.body.style.setProperty('--sd-ch', '0px'); },
  store() { try { localStorage.setItem('wr.sdCmd', JSON.stringify(this.S)); } catch (e) { /* (private mode, or it's full) */ } },
  /** shown or not (View, Command Bar) */
  toggle(on) {
    if (!this.el) return;
    this.S.open = on === undefined ? !this.S.open : !!on;
    this.store(); this.menu(null); this.fit();
    if (this.S.open) this.wake();
  },
  /** Ctrl+9: to it, from anywhere */
  come() { if (StudioUI.panelsHidden) { StudioUI.setPanels(false); StudioUI.renderRibbon(); } if (!this.S.open) { this.toggle(true); StudioUI.renderRibbon(); } this.wake(true); },
  async wake(focus) {
    if (focus) this.want = true;
    if (this.cm) { if (focus) { this.want = false; this.cm.focus(); } return; }
    if (this.waking) return;
    this.waking = true;
    const el = this.el, ok = await SdCode.load();
    if (this.el !== el || !el.isConnected) return;
    this.waking = false;
    this.editor(ok);
    if (this.want) { this.want = false; this.cm.focus(); }
  },
  /** each frame (studio.js update): what a command left going in the map goes on; not during a test (its commands are the game's own:
      studiolive.js run) */
  tick(dt) {
    if (!this.el) return;
    if (this.zs !== UI.scale) { this.zs = UI.scale; this.font(); if (this.cm) this.cm.refresh(); this.fit(); }
    if (!this.busy && !SdLive.on) RbxEdit.tick(dt);
    const now = performance.now();
    if (now - this.seenT > 250) { this.seenT = now; const b = this.el.querySelector('.stop'), on = !SdLive.on && RbxEdit.going(); if (b.classList.contains('hidden') === on) { b.classList.toggle('hidden', !on); this.ph(); } }
  },
  font() { const z = UI.scale || 1, h = this.el.querySelector('.sc-host'); h.style.zoom = 1 / z; h.style.fontSize = this.S.size * z + 'px'; },
  fsize() { return this.S.size; },
  zoom(d) { this.S.size = d ? clamp(this.S.size + d, 8, 40) : 14; this.store(); this.font(); if (this.cm) this.cm.refresh(); this.fit(); },
  /** as tall as what's in it: two lines (or as it's been dragged) to ten. The panels end above it (--sd-ch: index.html, studio.js viewRect) */
  fit() {
    if (!this.el) return;
    const c = this.plain ? null : this.cm, z = UI.scale || 1, n = Math.max(this.S.min, Math.min(SCB_MAX, c ? c.lineCount() : this.text().split('\n').length)), i = c ? c.getScrollInfo() : null;
    // (in the screen's own pixels, as CodeMirror has them (font): a line as tall as it is there, 4 above and below, the scroll bar of a line that's too long)
    const h = Math.ceil((n * this.line() + 8 + (i && i.width > i.clientWidth + 1 && n > 1 ? 10 : 0)) / z) + 1, was = this.tall;
    this.tall = this.S.open ? h : 0;
    this.el.classList.toggle('hidden', !this.S.open);
    if (this.tall === was && document.body.style.getPropertyValue('--sd-ch') === this.tall + 'px') return;
    document.body.style.setProperty('--sd-ch', this.tall + 'px');
    SdDock.clampFloats();
    if (this.cm && this.S.open) this.cm.refresh();
  },
  /** how tall a line is, in the screen's pixels */
  line() { const h = this.cm && !this.plain ? this.cm.defaultTextHeight() : 0; return h > 5 ? h : this.S.size * 1.45 * (UI.scale || 1); },
  /** its top edge (or the dots at its left) dragged */
  pull(e, g) {
    if (e.button) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId);
    const y0 = e.clientY, one = this.line(), n0 = Math.round(((this.tall - 1) * (UI.scale || 1) - 8) / one);
    const mv = ev => { const n = clamp(Math.round(n0 + (y0 - ev.clientY) / one), SCB_MIN, SCB_TALL); if (n !== this.S.min) { this.S.min = n; this.fit(); } };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); this.store(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  },

  // ---------------------------------------------------------------- the typing
  editor(ok) {
    const host = this.el.querySelector('.sc-host');
    this.font();
    this.el.querySelector('.sd-cmd-ph b').remove();
    if (!ok) {
      // (CodeMirror couldn't be fetched: a plain box)
      const p = this.plain = this.cm = document.createElement('textarea');
      p.className = 'sc-plain'; p.spellcheck = false; p.setAttribute('aria-label', 'Command Bar');
      p.refresh = () => undefined;
      p.addEventListener('input', () => { this.hi = -1; this.ran = false; this.drawn(); });
      p.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); p.setRangeText('\t', p.selectionStart, p.selectionEnd, 'end'); this.drawn(); } });
      host.appendChild(p);
      this.drawn();
      return;
    }
    const one = c => c.lineCount() === 1, Pass = CodeMirror.Pass;
    const cm = this.cm = CodeMirror(host, this.opts({
      'Shift-Enter': () => this.enter(), 'Ctrl-Enter': () => this.go(),
      Up: c => (one(c) ? this.step(1) : Pass), Down: c => (one(c) ? this.step(-1) : Pass), 'Ctrl-Up': () => this.step(1), 'Ctrl-Down': () => this.step(-1),
      Esc: c => { if (c.listSelections().length > 1) c.execCommand('singleSelection'); else c.getInputField().blur(); }
    }, { viewportMargin: Infinity, cursorScrollMargin: 0 }));
    // (what the editor's own functions go by: hints, mistakes, where a name's made (studiocode.js))
    this.cur = { c: 'Script', id: null, path: [], doc: cm.getDoc(), marks: [], err: null };
    cm.getInputField().setAttribute('aria-label', 'Command Bar');
    cm.on('change', (c, ch) => { if (ch.origin !== '+cmd') this.hi = -1; this.ran = false; clearTimeout(this.chkT); this.chkT = setTimeout(() => { if (this.cm === c) this.check(); }, 260); this.drawn(); });
    this.wire(cm);
    this.drawn();
  },
  onEnter() { if (this.S.ret) this.go(); else this.enter(); },
  text() { return !this.cm ? '' : this.plain ? this.plain.value : this.cm.getValue(); },
  /** s put in it, the cursor at its end (Ctrl+Z there is for what's typed from here on) */
  set(s) {
    if (this.plain) { this.plain.value = s; this.drawn(); return; }
    const c = this.cm, l = c.lastLine();
    c.replaceRange(s, { line: 0, ch: 0 }, { line: l, ch: c.getLine(l).length }, '+cmd');
    c.setCursor(c.lastLine(), 1e9);
    c.clearHistory();
  },
  /** it has other text in it: its height, "Run a command" while there's none, whether it's a saved one */
  drawn() {
    this.fit(); this.ph();
    const s = this.text(), b = this.el.querySelector('[data-c="keep"]'), on = !!s.trim() && this.S.kept.includes(s);
    b.classList.toggle('on', on); b.innerHTML = sduSvg(on ? 'marked' : 'mark'); b.title = on ? 'Saved: click to take it off the saved ones (Ctrl+B)' : 'Save this command (Ctrl+B)';
  },
  ph() {
    const p = this.el.querySelector('.sd-cmd-ph');
    p.classList.toggle('hidden', !!this.text());
    if (this.cm) p.style.left = (this.plain ? 10 : this.cm.getGutterElement().offsetWidth + 4) + 'px';
  },
  /** (the script editor's tabs and its foot: it hasn't any) */
  tabsHtml() { /* nothing */ },
  stat() { /* nothing */ },
  /** the names there are: a command before may have made some (x = 5: rbx.js) */
  get known() { const s = new Set(SdCode.known), vm = SdLive.on ? SdLive.vm() : RbxEdit.vm, own = vm && vm.barOwn; s.delete('script'); if (own) for (const k of own.keys()) s.add(Luau.dec(k)); return s; },
  /** a key while the Studio's open (studio.js key, before anything else). True: done */
  key(e, ctl, alt, shift) {
    const c = e.code;
    if (!this.el || !this.S) return false;
    if (ctl && !alt && !shift && (c === 'Digit9' || c === 'Numpad9')) { if (!e.repeat) this.come(); return true; }
    if (!this.S.open || !this.el.contains(document.activeElement)) return false;
    if (this.pop && this.pop.el.contains(document.activeElement)) return this.popKey(c);
    if (ctl && !alt && !shift && c === 'KeyB') { this.keep(); return true; }
    // (one just run, or nothing in it and nothing typed to take back: Undo is the map's, what the last command did)
    if (!SdLive.on && ctl && !alt && (c === 'KeyZ' || c === 'KeyY') && (this.ran || !this.text())) {
      const back = c === 'KeyZ' && !shift, h = this.plain || !this.cm ? { undo: 0, redo: 0 } : this.cm.historySize();
      if (this.ran || !(back ? h.undo : h.redo)) { if (!e.repeat) { if (back) Studio.undo(); else Studio.redo(); } return true; }
    }
    if (ctl && (c === 'Equal' || c === 'NumpadAdd')) { this.zoom(1); return true; }
    if (ctl && (c === 'Minus' || c === 'NumpadSubtract')) { this.zoom(-1); return true; }
    if (ctl && (c === 'Digit0' || c === 'Numpad0')) { this.zoom(0); return true; }
    if (this.plain) {
      if ((c === 'Enter' || c === 'NumpadEnter') && (ctl || (this.S.ret && !shift))) { this.go(); return true; }
      if ((c === 'ArrowUp' || c === 'ArrowDown') && (ctl || !this.text().includes('\n'))) { this.step(c === 'ArrowUp' ? 1 : -1); return true; }
      if (c === 'Escape') { this.plain.blur(); return true; }
    }
    return false;
  },

  // ---------------------------------------------------------------- run
  async go() {
    const src = this.text();
    if (!src.trim() || this.busy || !this.cm) return;
    this.busy = true;
    if (src.length <= SCB_LONG) { this.S.last = [src].concat(this.S.last.filter(x => x !== src)).slice(0, SCB_LAST); this.store(); }
    this.hi = -1; this.draft = '';
    const l = src.replace(/\s+$/, '').split('\n'), el = this.el;
    StudioUI.out('> ' + l[0].slice(0, 300) + (l.length > 1 ? ` … (${l.length} lines)` : ''), '', { id: null, path: [], line: 0, src: 'Studio' });
    let ok = false;
    try { ok = SdLive.on ? SdLive.run(src) : await RbxEdit.run(src); } catch (e) { console.error(e); StudioUI.out(`The Command Bar couldn't run that: ${e && e.message ? e.message : e}`, 'err', { id: null, path: [], line: 0, src: 'Studio' }); }
    this.busy = false;
    // (it stays, to run again or change: Up from it is the command before it, Down an empty bar)
    if (!ok || this.el !== el || this.text() !== src) return;
    this.ran = true; this.hi = this.S.last.indexOf(src);
    if (!this.plain) this.cm.changeGeneration(true);          // (what's typed next is an Undo of its own)
  },
  halt() { RbxEdit.stop(); this.seenT = 0; StudioUI.out('Stopped what commands had left running.', 'info', { id: null, path: [], line: 0, src: 'Studio' }); },
  /** to the command before (d 1) or after (-1) the one it's at */
  step(d) {
    const L = this.S.last, i = clamp(this.hi + d, -1, L.length - 1);
    if (i === this.hi) return;
    if (this.hi < 0) this.draft = this.text();
    this.hi = i;
    this.set(i < 0 ? this.draft : L[i]);
  },
  /** what's typed saved, or taken off the saved ones (s: that one of them) */
  keep(s) {
    const t = s === undefined ? this.text() : s, K = this.S.kept;
    if (!t.trim()) { StudioUI.note('Type a command first, then save it.'); return; }
    if (K.includes(t)) this.S.kept = K.filter(x => x !== t);
    else if (t.length > SCB_LONG) { StudioUI.note(`That's too long to save: ${SCB_LONG.toLocaleString('en-US')} letters at most.`); return; } else this.S.kept = [t].concat(K).slice(0, SCB_KEEP);
    this.store(); this.drawn();
    if (this.pop) this.menu(this.pop.tab, this.pop.i);
    Sfx.play('click', 0.35);
  },

  // ---------------------------------------------------------------- History: the commands before, the saved ones
  /** open at a tab ('last', 'kept'), or shut (null) */
  menu(tab, at) {
    const was = this.pop;
    if (was) { this.pop = null; was.el.remove(); }
    const b = this.el && this.el.querySelector('[data-c="hist"]');
    if (b) b.classList.toggle('on', !!tab);
    if (!tab) return;
    const el = document.createElement('div'), P = this.pop = { el, tab, l: tab === 'last' ? this.S.last : this.S.kept, i: 0 };
    el.className = 'sd-cmd-pop'; el.tabIndex = -1;
    // (a saved one's name, if you like: a comment in its first line)
    const row = (s, i) => { const l = s.split('\n').filter(x => x.trim()), nm = /^\s*--+(?!\[)\s*(.*\S)/.exec(l[0]), a = nm && l.length > 1 ? nm[1] : l[0], r = l.slice(1), on = this.S.kept.includes(s);
      return `<div class="sd-cmd-r${nm && l.length > 1 ? ' nm' : ''}" data-i="${i}" title="${escapeHtml(s.slice(0, 700))}"><span><b>${escapeHtml(a.trim().slice(0, 160))}</b>${r.length ? `<small>${escapeHtml(r[0].trim().slice(0, 160))}${r.length > 1 ? ` … (${l.length} lines)` : ''}</small>` : ''}</span><button data-k title="${on ? 'Saved: click to take it off' : 'Save it'}" aria-label="${on ? 'Take it off the saved ones' : 'Save it'}"${on ? ' class="on"' : ''}>${sduSvg(on ? 'marked' : 'mark')}</button></div>`; };
    el.innerHTML = `<div class="sd-cmd-tb"><button data-h="last"${tab === 'last' ? ' class="on"' : ''}>Recent</button><button data-h="kept"${tab === 'kept' ? ' class="on"' : ''}>Saved${this.S.kept.length ? ` <i>${this.S.kept.length}</i>` : ''}</button></div>`
      + `<div class="sd-cmd-l">${P.l.map(row).join('') || `<p>${tab === 'last' ? 'The last ten commands you run are kept here.' : 'None saved yet. Ctrl+B (or the bookmark) saves the command you\'re typing; a comment in its first line is its name here.'}</p>`}</div>`
      + `<label class="sd-tick"><input type="checkbox"${this.S.ret ? ' checked' : ''}><i></i>Enter runs the command (Shift+Enter: a new line)</label>`;
    el.addEventListener('click', e => {
      const h = e.target.closest('[data-h]'), k = e.target.closest('[data-k]'), r = e.target.closest('.sd-cmd-r');
      if (h) { this.menu(h.dataset.h); return; }
      if (k && r) { this.keep(P.l[+r.dataset.i]); return; }
      if (r) this.take(+r.dataset.i);
    });
    el.querySelector('input').addEventListener('change', e => { this.S.ret = e.target.checked; this.store(); el.focus(); });
    this.el.appendChild(el);
    this.popAt(clamp(at || 0, 0, Math.max(0, P.l.length - 1)));
    if (Input.scheme !== 'touch') el.focus();
  },
  popAt(i) {
    const P = this.pop, R = P.el.querySelectorAll('.sd-cmd-r');
    if (!R.length) return;
    if (R[P.i]) R[P.i].classList.remove('on');
    P.i = i;
    R[i].classList.add('on'); R[i].scrollIntoView({ block: 'nearest' });
  },
  /** the arrows, Enter, Esc in it (left and right: the other tab). Nothing else pressed there is the Studio's either */
  popKey(c) {
    const P = this.pop, n = P.l.length;
    if (c === 'F5') return false;
    if (c === 'Escape') { this.menu(null); this.wake(true); } else if (c === 'ArrowLeft' || c === 'ArrowRight') this.menu(P.tab === 'last' ? 'kept' : 'last');
    else if (n && (c === 'ArrowDown' || c === 'ArrowUp')) this.popAt((P.i + (c === 'ArrowDown' ? 1 : -1) + n) % n);
    else if (n && (c === 'Enter' || c === 'NumpadEnter')) this.take(P.i);
    return true;
  },
  /** one of them put in the bar, to run or to change */
  take(i) {
    const s = this.pop.l[i];
    this.menu(null);
    if (!this.cm || s === undefined) return;
    if (this.hi < 0) this.draft = this.text();
    this.hi = this.S.last.indexOf(s);
    this.set(s);
    if (Input.scheme !== 'touch') this.cm.focus();
  }
}, SdCode);
