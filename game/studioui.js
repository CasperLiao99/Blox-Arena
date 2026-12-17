/* =====================================================================
   studioui.js — the Map Studio's panels (studio.js has the map, the camera
   and the handles). Laid out as Roblox Studio's (their ask, 2026-12-16), in
   our look: a ribbon along the top (Clipboard, Tools, Insert, Material,
   Colour, Snap, Undo / Redo, the map's History, Test, Publish, Exit),
   Explorer down the left (everything in the map; a click selects, a double
   click looks at it), Properties down the right (what's selected; nothing
   selected: the map's own settings), the Team at the top right (who's
   editing, in their colours: a click takes you to their camera), a status
   line along the bottom. Before it: the start page, every map you can edit
   and a new one, each with who made it, changed it and published it.
   On a touch screen (their answer, 2026-12-17) the same, and a few round
   buttons on the 3D view for what the keys do there (studio.js: the
   fingers): up and down, Multi (Shift), Box (a box to select with), Look
   at it (F), the panels out of the way.
   ===================================================================== */
'use strict';

const SDU_ICONS = {
  select: 'M5 3l13 8.2-5.8 1.3 3.4 6.6-2.3 1.2-3.4-6.7L5 18z',
  move: 'M12 2l3.5 3.5h-2.3V11H19V8.7l3.5 3.3-3.5 3.3V13h-5.8v5.5h2.3L12 22l-3.5-3.5h2.3V13H5v2.3L1.5 12 5 8.7V11h5.8V5.5H8.5z',
  scale: 'M3 3h7v2H6.4l4.3 4.3-1.4 1.4L5 6.4V10H3zm18 18h-7v-2h3.6l-4.3-4.3 1.4-1.4 4.3 4.3V14h2z',
  rotate: 'M12 4a8 8 0 0 1 7.4 5H22l-3.5 4.5L15 9h2.2A6 6 0 1 0 18 14h2.1A8 8 0 1 1 12 4z',
  part: 'M12 2 3 7v10l9 5 9-5V7zm0 2.3L18.7 8 12 11.7 5.3 8zM5 9.7l6 3.3v6.7l-6-3.3zm8 10V13l6-3.3v6.7z',
  ramp: 'M2 20h20V6z',
  start: 'M12 2a5 5 0 0 1 5 5c0 3.6-5 9-5 9s-5-5.4-5-9a5 5 0 0 1 5-5zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 19h14v3H5z',
  copy: 'M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM4 7h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v11h11V9z',
  paste: 'M9 2h6v2h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3zm0 4H6v14h12V6h-3v2H9z',
  dup: 'M4 4h10v2H6v8H4zm4 4h12v12H8zm2 2v8h8v-8z',
  del: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm3 2v8h2v-8zm4 0v8h2v-8z',
  undo: 'M12.5 8c-2.6 0-5 1-6.9 2.6L2 7v9h9l-3.6-3.6A8 8 0 0 1 20.1 16l2.4-.8A10.5 10.5 0 0 0 12.5 8z',
  redo: 'M11.5 8c2.6 0 5 1 6.9 2.6L22 7v9h-9l3.6-3.6A8 8 0 0 0 3.9 16l-2.4-.8A10.5 10.5 0 0 1 11.5 8z',
  play: 'M7 4v16l13-8z',
  stop: 'M6 6h12v12H6z',
  pub: 'M12 2 5 9h4v6h6V9h4zM5 18h14v3H5z',
  exit: 'M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2.5h8.5v-13H10zM8 7.5l1.8 1.8-1.5 1.5H15v2.4H8.3l1.5 1.5L8 16.5 3.5 12z',
  mat: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  color: 'M12 3c5 0 9 3.6 9 8 0 2.8-2.2 4-4.5 4H15a1.5 1.5 0 0 0-1 2.6c.3.3.5.8.5 1.2 0 1.2-1 2.2-2.5 2.2-5 0-9-4-9-9s4-9 9-9zM7.5 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm3-4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm5 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  plus: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
  hist: 'M13 3a9 9 0 1 1-8.5 12h2.2A7 7 0 1 0 6 9.5L8.5 12H2V5.5l2.6 2.6A9 9 0 0 1 13 3zm-1 4h2v5.2l4 2.4-1 1.7-5-3z',
  up: 'M12 5 4.5 13.5h5V19h5v-5.5h5z',
  down: 'M12 19l7.5-8.5h-5V5h-5v5.5h-5z',
  multi: 'M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm0 10h8v8h-8zm2 2v4h4v-4zM3 13h8v8H3zm2 2v4h4v-4z',
  box: 'M3 3h4v2H5v2H3zm6 0h6v2H9zm8 0h4v4h-2V5h-2zM3 9h2v6H3zm16 0h2v6h-2zM3 17h2v2h2v2H3zm16 0h2v4h-4v-2h2zM9 19h6v2H9z',
  eye: 'M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  panels: 'M3 4h18v16H3zm2 2v12h4V6zm6 0v12h8V6z',
  turnY: 'M12 5c4.4 0 8 1.8 8 4.5 0 1.7-1.5 3.1-3.8 3.9l-.5-2c1.4-.5 2.3-1.2 2.3-1.9C18 8.3 15.4 7 12 7s-6 1.3-6 2.5c0 .8 1.2 1.6 3 2.1V10l3.5 3-3.5 3v-2.4C5.9 13 4 11.4 4 9.5 4 6.8 7.6 5 12 5zm-1 12h2v3h-2z',
  tipX: 'M5 19V9a6 6 0 0 1 10.2-4.3L17 3v6h-6l2.4-2.4A4 4 0 0 0 7 9v10zm6 0v-6h9v6z',
  upright: 'M4 19h16v2H4zm6-14h4v12h-4z'
};
const sduSvg = (k, cls) => `<svg class="${cls || 'sdi'}" viewBox="0 0 24 24"><path d="${SDU_ICONS[k]}"/></svg>`;
const sduNum = v => (Math.round(v * 1000) / 1000).toString();
/** how long ago a time was, in words (as the website's: site.js) */
function sduAgo(ms) {
  if (!ms) return 'a while ago';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  const u = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
  let i = 0;
  while (i < u.length - 1 && s >= u[i + 1][0]) i++;
  const n = Math.floor(s / u[i][0]);
  return `${n} ${u[i][1]}${n === 1 ? '' : 's'} ago`;
}
/** a time as a date and a clock (a history entry's, on hover) */
const sduWhen = ms => (ms ? new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');      // (in the game's English)
/** the touch pad's buttons (studio.js's fingers do the rest): [action, label, icon, held (true) or a toggle / a press] */
const SDU_TPAD = [['up', 'Up', 'up', true], ['down', 'Down', 'down', true], ['multi', 'Multi', 'multi'], ['box', 'Box', 'box'], ['look', 'Look at', 'eye'], ['panels', 'Panels', 'panels']];

const StudioUI = {
  el: null, hub: null, menu: null, expT: 0,
  log: [], made: null, histOpen: null,      // the open map's history, and which history is showing (an id, or null)
  panelsHidden: false,

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'studio'; el.className = 'hidden';
    document.body.appendChild(el);
    const hub = this.hub = document.createElement('div');
    hub.id = 'sdhub'; hub.className = 'ov hidden';
    document.body.appendChild(hub);
    el.addEventListener('click', e => { const b = e.target.closest('[data-sd]'); if (b && el.contains(b)) this.act(b.dataset.sd, b, e); });
    el.addEventListener('dblclick', e => { const r = e.target.closest('.sd-row'); if (r) { Studio.select([r.dataset.id]); Studio.focus(); } });
    el.addEventListener('change', e => this.change(e.target));
    el.addEventListener('input', e => { if (e.target.classList.contains('sd-q')) { this.q = e.target.value.trim().toLowerCase(); this.renderExplorer(); } });
    el.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.code === 'Enter') e.target.blur(); if (e.code !== 'Escape') e.stopPropagation(); });
    el.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && b !== this.hov) { this.hov = b; Sfx.play('hover', 0.25); } });
    // (the touch pad's Up and Down: held while a finger's on them)
    el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-tp]'); if (b) this.tpad(b, true, e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { const b = e.target.closest('[data-tp]'); if (b) this.tpad(b, false, e); });
    hub.addEventListener('click', e => {
      if (e.target === hub) { if (!this.closeHist()) this.closeHub(); return; }
      const b = e.target.closest('[data-hub]');
      if (b) this.hubAct(b.dataset.hub, b);
    });
    hub.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); });
    addEventListener('keydown', e => { if (e.code === 'Escape' && G.uiOpen === 'sdhub') { e.preventDefault(); e.stopImmediatePropagation(); if (!this.closeHist()) this.closeHub(); } }, true);
  },
  typing() { const a = document.activeElement; return !!a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && (this.el.contains(a) || this.hub.contains(a)); },

  // ---------------------------------------------------------------- the start page
  openHub() {
    if (!Studio.canUse()) { UI.toast('The Map Studio is for the Owner and admins, online.'); return; }
    if (G.state !== 'lobby' || G.uiOpen) return;
    G.uiOpen = 'sdhub';
    Input.unlock();
    this.list = null;
    this.histOpen = null;
    this.renderHub();
    this.hub.classList.remove('hidden', 'out');
    Net.send({ t: 'sd_list' });
    Sfx.play('click', 0.6);
  },
  closeHub(quiet) {
    if (G.uiOpen === 'sdhub') G.uiOpen = null;
    this.histOpen = null;
    if (this.hub.classList.contains('hidden')) return;
    this.hub.classList.add('out');
    clearTimeout(this.hub._t);
    this.hub._t = setTimeout(() => { this.hub.classList.add('hidden'); this.hub.classList.remove('out'); }, 160);
    if (!quiet) Sfx.play('click', 0.5);
  },
  refreshHub() { if (G.uiOpen === 'sdhub') Net.send({ t: 'sd_list' }); },
  onList(m) { this.list = m; if (G.uiOpen === 'sdhub') this.renderHub(); },
  renderHub() {
    const L = this.list, drafts = L ? L.drafts : [], live = L ? L.live : [];
    const draftOf = id => drafts.find(d => d.id === id), liveOf = id => live.find(d => d.id === id);
    const who = d => (d && d.ed && d.ed.length ? `<span class="sdh-ed">${escapeHtml(d.ed.slice(0, 3).join(', '))}${d.ed.length > 3 ? ' +' + (d.ed.length - 3) : ''} editing</span>` : '');
    // (who made it, who changed it last, who published it: their ask, 2026-12-17. All of it: History)
    const meta = (d, l) => {
      const lines = [];
      if (d && d.mk) lines.push(`Made by <b>${escapeHtml(d.mk)}</b>`);
      if (d && d.by) lines.push(`Last change by <b>${escapeHtml(d.by)}</b>, <span title="${escapeHtml(sduWhen(d.at))}">${sduAgo(d.at)}</span>`);
      if (l && l.by) lines.push(`Published by <b>${escapeHtml(l.by)}</b>, <span title="${escapeHtml(sduWhen(l.at))}">${sduAgo(l.at)}</span>`);
      return lines.length ? `<div class="sdh-meta">${lines.join('<br>')}</div>` : '';
    };
    const card = (id, name, pic, chip, d, l, own) => `<div class="sdh-card"><div class="sdh-pic">${pic ? `<img src="${pic}" alt="">` : sduSvg('part', 'sdh-ph')}</div>`
      + `<div class="sdh-in"><b>${escapeHtml(name)}</b><span class="sdh-chip ${chip[0]}">${chip[1]}</span>${who(d)}${meta(d, l)}</div>`
      + `<div class="sdh-bs">${d ? `<button class="sdh-b" data-hub="hist" data-id="${id}" title="Who changed and published it">${sduSvg('hist')}History</button>` : ''}`
      + `<button class="sdh-b go" data-hub="edit" data-id="${id}">Edit</button>`
      + `${own && Account.isOwner() ? `<button class="sdh-b no" data-hub="del" data-id="${id}" title="Delete this map for good">${sduSvg('del')}</button>` : ''}</div></div>`;
    const builtIn = Object.values(MapStore.built).map(m => {
      const d = draftOf(m.id), l = liveOf(m.id);
      const chip = l ? ['pub', 'Edited · in the game'] : d ? ['draft', 'Edited · not published'] : ['orig', 'Original'];
      return card(m.id, (d && d.name) || m.name, UI.mapThumbs[m.id], chip, d, l, false);
    }).join('');
    const mine = drafts.filter(d => !MapStore.built[d.id]).map(d => card(d.id, d.name, liveOf(d.id) ? UI.mapThumbs[d.id] : null, liveOf(d.id) ? ['pub', 'In the game'] : ['draft', 'Not published'], d, liveOf(d.id), true)).join('');
    this.hub.innerHTML = `<div class="sdh-box"><div class="sdh-top"><div><div class="sdh-t">Map Studio</div><div class="sdh-s">Build maps together: everyone with a map open sees the others' changes as they make them.</div></div>`
      + `<button class="sdh-x" data-hub="close" title="Close (Esc)">${sduSvg('x')}</button></div>`
      + `<div class="sdh-new"><span class="sdh-l">New map</span><input class="sdh-name" maxlength="24" placeholder="Name it" value="${escapeHtml(this.newName || '')}">`
      + [[60, 'Small'], [90, 'Medium'], [130, 'Large'], [180, 'Huge']].map(([s, n]) => `<button class="sdh-size${(this.newSize || 90) === s ? ' on' : ''}" data-hub="size" data-s="${s}">${n}<small>${s}×${s}</small></button>`).join('')
      + `<button class="sdh-b go big" data-hub="new">${sduSvg('plus')}Create</button></div>`
      + `<div class="sdh-h">Your maps</div><div class="sdh-grid">${L ? mine || '<div class="sdh-none">None yet: make one above.</div>' : '<div class="sdh-none">Loading…</div>'}</div>`
      + `<div class="sdh-h">The game's maps <small>(published, an edited one takes the original's place; the original stays, to go back to)</small></div><div class="sdh-grid">${builtIn}</div></div>`;
  },
  hubAct(k, b) {
    if (k === 'close') { this.closeHub(); return; }
    if (k === 'hclose') { this.closeHist(); Sfx.play('click', 0.4); return; }
    if (k === 'size') { this.newSize = +b.dataset.s; this.newName = this.hub.querySelector('.sdh-name').value; this.renderHub(); Sfx.play('click', 0.4); return; }
    if (k === 'new') {
      const name = this.hub.querySelector('.sdh-name').value.trim().replace(/\s+/g, ' ');
      if (!name) { UI.toast('Name the map first.'); Sfx.play('empty', 0.6); return; }
      const id = 'c' + Math.random().toString(36).slice(2, 9);
      this.newName = '';
      Studio.open(id, Studio.initNew(name.slice(0, 24), this.newSize || 90));
      Sfx.play('go', 0.5);
      return;
    }
    const id = b.dataset.id;
    if (k === 'edit') {
      // (a game map nobody's edited yet starts as it is; a draft there already opens as it was left)
      const d = this.list && this.list.drafts.find(x => x.id === id);
      const m = MapStore.built[id];
      Studio.open(id, !d && m ? Studio.initFrom(m) : null);
      Sfx.play('go', 0.5);
      return;
    }
    if (k === 'hist') {
      // (the server reads it: sd_hist comes back, onHist)
      const d = this.list && this.list.drafts.find(x => x.id === id);
      this.histOpen = id;
      this.showHist(this.hub, d ? d.name : id, null, null, true);
      Net.send({ t: 'sd_hist', id });
      Sfx.play('click', 0.4);
      return;
    }
    if (k === 'del') {
      const d = this.list && this.list.drafts.find(x => x.id === id);
      this.ask(`Delete "${d ? d.name : id}" for good? It comes out of the game too.`, 'Delete', () => Net.send({ t: 'sd_del', id }), true);
    }
  },

  // ---------------------------------------------------------------- the map's history (their ask, 2026-12-17)
  /** the history of the map that's open, as the server sent it with the map (sd_open) */
  setHist(log, made) { this.log = Array.isArray(log) ? log.slice() : []; this.made = made || null; },
  /** the server: a whole history (log: one asked for from the start page), or one entry, new or grown (e: the open map's) */
  onHist(m) {
    if (m.e) {
      if (!Studio.on || m.id !== Studio.id) return;
      const j = this.log.findIndex(x => x.i === m.e.i);
      if (j >= 0) this.log.splice(j, 1);
      this.log.push(m.e);
      if (this.histOpen === m.id) this.renderHist();
      return;
    }
    if (m.log && this.histOpen === m.id && G.uiOpen === 'sdhub') {
      const d = this.list && this.list.drafts.find(x => x.id === m.id);
      this.showHist(this.hub, d ? d.name : m.id, m.log, m.made, true);
    }
  },
  /** a sd_saved came: the times in an open history move on */
  histSaved() { if (Studio.on && this.histOpen === Studio.id) this.renderHist(); },
  /** the History panel over the studio (the ribbon's History) */
  openHist() {
    if (this.closeHist()) { Sfx.play('click', 0.4); return; }
    this.closeMenus();
    this.histOpen = Studio.id;
    this.renderHist();
    Sfx.play('click', 0.4);
  },
  renderHist() { if (Studio.on && this.histOpen === Studio.id) this.showHist(this.el, Studio.meta.name, this.log, this.made, false); },
  /** the history drawn into a panel in host (the studio, or the start page: hub): newest first. log null: still coming */
  showHist(host, name, log, made, hub) {
    let p = host.querySelector('.sd-hist');
    const fresh = !p;
    if (fresh) { p = document.createElement('div'); p.className = 'sd-hist' + (hub ? ' hub' : ''); host.appendChild(p); }
    const by = n => `<b>${escapeHtml(n || 'Someone')}</b>`;
    const line = e => {
      const base = e.base && MapStore.built[e.base] ? MapStore.built[e.base].name : null;
      const what = e.k === 'new' ? `${by(e.by)} started it${base ? ` from ${escapeHtml(base)}` : ''}`
        : e.k === 'pub' ? `${by(e.by)} published it${e.rev ? ` (version ${e.rev})` : ''}`
          : e.k === 'unpub' ? `${by(e.by)} took it out of the game`
            : `${by(e.by)} changed it${e.n ? `: ${e.n} ${e.n === 1 ? 'change' : 'changes'}` : ''}`;
      const span = e.k === 'edit' && e.t0 && e.at - e.t0 > 90000 ? ` (over ${Math.round((e.at - e.t0) / 60000)} min)` : '';
      return `<div class="sd-he ${e.k}"><i></i><div><div class="sd-hw">${what}${span}</div>`
        + `<div class="sd-ht" title="${escapeHtml(sduWhen(e.at))}">${sduAgo(e.at)} · ${escapeHtml(sduWhen(e.at))}</div></div></div>`;
    };
    const L = log ? log.slice().reverse() : null;
    // (an older draft, from before the history: who made it isn't known, only what's happened since)
    const madeLine = made && !(log || []).some(e => e.k === 'new') ? `<div class="sd-he new"><i></i><div><div class="sd-hw">${by(made.by)} started it</div><div class="sd-ht">${escapeHtml(sduWhen(made.at))}</div></div></div>` : '';
    p.innerHTML = `<div class="sd-hh">${sduSvg('hist')}<div><b>History</b><span>${escapeHtml(name)}</span></div><button class="sd-hx" ${hub ? 'data-hub="hclose"' : 'data-sd="hist"'} title="Close (Esc)">${sduSvg('x')}</button></div>`
      + `<div class="sd-hl">${!L ? '<div class="sd-hn">Loading…</div>' : L.length || madeLine ? L.map(line).join('') + madeLine : '<div class="sd-hn">Nothing yet: changes and publishes show here.</div>'}</div>`
      + '<div class="sd-hf">Who started it, who changed it and how much (as Undo counts them), who published it: the last 150.</div>';
  },
  /** the History panel shut, if it's open: true if it was */
  closeHist() {
    const p = (this.el && this.el.querySelector('.sd-hist')) || (this.hub && this.hub.querySelector('.sd-hist'));
    this.histOpen = null;
    if (!p) return false;
    p.remove();
    return true;
  },

  // ---------------------------------------------------------------- the studio's panels
  enter() {
    this.q = '';
    this.histOpen = null;
    this.el.innerHTML = '<div class="sd-rib"></div><div class="sd-exp"><div class="sd-ph">Explorer</div><input class="sd-q" placeholder="Filter" maxlength="30"><div class="sd-list"></div></div>'
      + '<div class="sd-props"><div class="sd-ph">Properties</div><div class="sd-pb"></div></div><div class="sd-team"></div><div class="sd-stat"></div>'
      + '<div class="sd-tags"></div><div class="sd-mq hidden"></div><div class="sd-tip hidden"></div>'
      + `<div class="sd-stick">${MOB_DOT_A.map(() => '<b></b>').join('')}<i></i></div>`
      + `<div class="sd-tpad">${SDU_TPAD.map(([k, n, ic]) => `<button class="sd-tb" data-tp="${k}" aria-label="${n}">${sduSvg(ic)}<span>${n}</span></button>`).join('')}</div>`
      + `<div class="sd-test hidden"><span>${sduSvg('play')}Testing</span><button data-sd="stop">${sduSvg('stop')}Stop <small>Esc</small></button></div>`;
    const st = this.el.querySelector('.sd-stick');
    this.stk = { el: st, knob: st.querySelector('i'), dots: [...st.querySelectorAll('b')] };
    this.el.classList.remove('hidden');
    this.renderRibbon();
    this.render();
    this.renderWho();
    this.touch();
  },
  leave() {
    this.closeMenus();
    this.closeHist();
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
    this.stk = null;
  },
  render() {
    if (!Studio.on) return;
    this.renderProps();
    // (the list: not more than a few times a second, a drag streams changes)
    const now = performance.now();
    if (now - this.expT > 150) { this.expT = now; this.renderExplorer(); }
    else { clearTimeout(this.expTo); this.expTo = setTimeout(() => { this.expT = performance.now(); this.renderExplorer(); }, 160); }
    this.status();
    this.renderTools();
  },
  renderRibbon() {
    const r = this.el.querySelector('.sd-rib');
    const B = (k, label, icon, title) => `<button class="sd-b" data-sd="${k}" title="${escapeHtml(title || label)}">${sduSvg(icon)}<span>${label}</span></button>`;
    // (small, three to a column, as Roblox Studio's Clipboard)
    const S = (k, label, icon, title) => `<button class="sd-s" data-sd="${k}" title="${escapeHtml(title || label)}">${sduSvg(icon)}<span>${label}</span></button>`;
    const sel = (f, list, cur, txt) => `<select class="sd-sel" data-f="${f}">${list.map(s => `<option value="${s}"${s === cur ? ' selected' : ''}>${txt(s)}</option>`).join('')}</select>`;
    r.innerHTML = `<div class="sd-name"><b>${escapeHtml(Studio.meta.name)}</b><span class="sd-tc">Team Create</span></div>`
      + `<div class="sd-g"><div class="sd-gb">${B('paste', 'Paste', 'paste', 'Paste (Ctrl+V)')}<div class="sd-col">${S('copy', 'Copy', 'copy', 'Copy (Ctrl+C)')}${S('dup', 'Duplicate', 'dup', 'Duplicate (Ctrl+D)')}${S('del', 'Delete', 'del', 'Delete (Del)')}</div></div><div class="sd-gl">Clipboard</div></div>`
      + `<div class="sd-g"><div class="sd-gb">${B('t-select', 'Select', 'select', 'Select (1)')}${B('t-move', 'Move', 'move', 'Move (2)')}${B('t-scale', 'Scale', 'scale', 'Scale (3)')}${B('t-rotate', 'Rotate', 'rotate', 'Rotate (4): by the Turn snap\'s steps, any angle with it off')}</div><div class="sd-gl">Tools</div></div>`
      + `<div class="sd-g"><div class="sd-gb">${B('m-insert', 'Part', 'part', 'Insert a part or a start')}${B('m-mat', 'Material', 'mat')}${B('m-color', 'Color', 'color')}</div><div class="sd-gl">Insert · Edit</div></div>`
      + `<div class="sd-g"><div class="sd-gb sd-set">`
      + `<label class="sd-snap" title="Move and Scale go this far a step">Move${sel('snap', SD_SNAPS, Studio.snap, s => (s ? s + ' m' : 'Off'))}</label>`
      + `<label class="sd-snap" title="Rotate turns this far a step (Off: any angle)">Turn${sel('turn', SD_TURNS, Studio.turnSnap, s => (s ? s + '°' : 'Off'))}</label>`
      + `<label class="sd-snap">Fly${sel('speed', [0.5, 1, 2, 4], Studio.speed, s => s + '×')}</label>`
      + `<button class="sd-tg sd-loc" data-sd="local" title="The handles along the part's own sides, or the world's (Ctrl+L)">Local</button></div><div class="sd-gl">Snap · Settings</div></div>`
      + `<div class="sd-g"><div class="sd-gb">${B('undo', 'Undo', 'undo', 'Undo (Ctrl+Z)')}${B('redo', 'Redo', 'redo', 'Redo (Ctrl+Y)')}${B('hist', 'History', 'hist', 'Who changed and published this map')}</div><div class="sd-gl">Undo · History</div></div>`
      + `<div class="sd-g"><div class="sd-gb">${B('test', 'Test', 'play', 'Walk the map as a player, here')}${B('pub', 'Publish', 'pub', 'Put this map in the game')}${B('exit', 'Exit', 'exit', 'Back to the lobby')}</div><div class="sd-gl">Test · Publish</div></div>`;
    this.renderTools();
  },
  renderTools() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-sd^="t-"]').forEach(b => b.classList.toggle('on', b.dataset.sd === 't-' + Studio.tool));
    const loc = this.el.querySelector('.sd-loc');
    if (loc) { loc.classList.toggle('on', Studio.local); loc.textContent = Studio.local ? 'Local' : 'World'; }
  },
  /** a drop-down under a ribbon button: what's in it */
  openMenu(kind, btn) {
    if (this.closeMenus() === kind) return;
    this.closeHist();
    const m = document.createElement('div');
    m.className = 'sd-menu';
    m.dataset.k = kind;
    if (kind === 'm-insert') {
      m.innerHTML = '<div class="sd-mh">Parts</div>' + Object.entries(SD_INSERT).map(([k, t]) => `<button class="sd-mi" data-sd="ins" data-k="${k}">${sduSvg(k === 'ramp' ? 'ramp' : 'part')}${t.n}</button>`).join('')
        + '<div class="sd-mh">Starts</div>' + Object.entries(SD_SIDES).map(([k, s]) => `<button class="sd-mi" data-sd="ins" data-k="${k}"><i class="sd-dot" style="background:${s.c}"></i>${s.n}</button>`).join('');
    } else if (kind === 'm-mat') {
      m.classList.add('wide');
      m.innerHTML = '<div class="sd-mh">Material</div><div class="sd-mats">' + this.matTiles(this.selColor()) + '</div>';
    } else if (kind === 'm-color') {
      m.classList.add('wide');
      m.innerHTML = '<div class="sd-mh">Color</div><div class="sd-sw">' + SD_SWATCH.map(c => `<button class="sd-swb" data-sd="col" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('') + '</div>'
        + `<label class="sd-cl">Any colour<input type="color" class="sd-ci" data-f="colorPick" value="${this.selColor()}"></label>`;
    }
    this.el.appendChild(m);
    const r = btn.getBoundingClientRect(), z = UI.scale || 1;
    m.style.left = Math.min(r.left / z, 1366 - m.offsetWidth - 8) + 'px';
    m.style.top = (r.bottom / z + 4) + 'px';
    this.menu = m;
  },
  closeMenus() {
    const m = this.menu;
    if (!m) return null;
    this.menu = null;
    m.remove();
    return m.dataset.k;
  },
  selColor() {
    for (const id of Studio.sel) { const v = Studio.view.get(id); if (sdIsPart(v)) return v[6]; }
    return '#c4cad2';
  },
  /** the materials as tiles, their pictures in the colour c */
  matTiles(c, cur) {
    const pic = k => {
      this.matPics = this.matPics || {};
      if (this.matPics[k] === undefined) {
        const t = k === 'tile' ? World.tileTex : k === 'stud' ? World.grainTex : World.matTex[k];
        this.matPics[k] = t && t.image && t.image.toDataURL ? t.image.toDataURL() : '';
      }
      return this.matPics[k];
    };
    return SD_MATS.map(([k, n]) => `<button class="sd-mat${cur === k ? ' on' : ''}${k === 'neon' || k === 'ceilLight' ? ' glow' : k === 'glass' ? ' glass' : ''}" data-sd="mat" data-k="${k}" title="${n}">`
      + `<i style="background-color:${c};${pic(k) ? `background-image:url(${pic(k)})` : ''}"></i><span>${n}</span></button>`).join('');
  },
  act(k, b, e) {
    if (k.startsWith('t-')) { Studio.setTool(k.slice(2)); Sfx.play('click', 0.4); return; }
    if (k.startsWith('m-')) { this.openMenu(k, b); Sfx.play('click', 0.4); return; }
    switch (k) {
      case 'paste': Studio.paste(false); break;
      case 'copy': Studio.copy(); break;
      case 'dup': Studio.paste(true); break;
      case 'del': Studio.del(); break;
      case 'undo': Studio.undo(); break;
      case 'redo': Studio.redo(); break;
      case 'hist': this.openHist(); return;
      case 'local': Studio.setLocal(!Studio.local); break;
      case 'test': Studio.test(); break;
      case 'stop': Studio.stopTest(); break;
      case 'pub': this.ask(`Publish "${Studio.meta.name}"? Everyone gets it at once.${Studio.base ? ' It takes the original ' + (MapStore.built[Studio.base] || {}).name + '\'s place.' : ' Then pick which modes vote on it: Maps for Each Mode.'}`, 'Publish', () => Studio.publish()); break;
      case 'unpub': this.ask('Take this map back out of the game?' + (Studio.base ? ' The original comes back.' : ''), 'Take it out', () => Net.send({ t: 'sd_unpub', id: Studio.id }), true); break;
      case 'exit': Studio.leave(); break;
      case 'ins': this.closeMenus(); Studio.insert(b.dataset.k); break;
      case 'mat': this.closeMenus(); this.setMat(b.dataset.k); break;
      case 'col': this.closeMenus(); this.setColor(b.dataset.c); break;
      case 'who': Studio.goTo(+b.dataset.id); break;
      case 'row': Studio.select([b.dataset.id], e.shiftKey || e.ctrlKey || e.metaKey || Studio.tMulti); break;
      case 'side': Studio.edit(v => (sdIsPart(v) ? v : Object.assign(v, { sp: b.dataset.k }))); break;
      case 'shape': Studio.edit(v => { if (!sdIsPart(v)) return v; v[9] = b.dataset.k === 'block' ? 0 : (v[9] || '+z'); return v; }); break;
      case 'rise': Studio.edit(v => { if (sdIsPart(v) && v[9]) v[9] = b.dataset.k; return v; }); break;
      case 'pmat': this.setMat(b.dataset.k); break;
      case 'pcol': this.setColor(b.dataset.c); break;
      // (Properties' quick turns: Ctrl+R, Ctrl+T, and upright again; for a touch screen too)
      case 'turnY': Studio.turnSel(1); return;
      case 'tipX': Studio.turnSel(0); return;
      case 'upright': Studio.edit(v => (sdIsPart(v) ? sdWithOri(v, [0, 0, 0]) : v)); break;
    }
    if (k !== 'row' && k !== 'who') Sfx.play('click', 0.4);
  },
  setMat(k) {
    if (!Studio.sel.length) { UI.toast('Select some parts first.'); return; }
    Studio.edit(v => { if (sdIsPart(v)) { v[7] = k; if (k === 'neon' || k === 'ceilLight') v[8] = false; } return v; });
  },
  setColor(c) {
    if (!Studio.sel.length) { UI.toast('Select some parts first.'); return; }
    const col = '#' + new THREE.Color(c).getHexString();
    Studio.edit(v => { if (sdIsPart(v)) v[6] = col; return v; });
  },
  /** a value typed or picked in a panel */
  change(t) {
    const f = t.dataset.f;
    if (!f) return;
    const num = () => { const n = parseFloat(t.value); return Number.isFinite(n) ? n : null; };
    if (f === 'snap') { Studio.snap = +t.value; this.status(); return; }
    if (f === 'turn') { Studio.turnSnap = +t.value; this.status(); return; }
    if (f === 'speed') { Studio.speed = +t.value; return; }
    if (f === 'colorPick') { this.setColor(t.value); return; }
    if (f === 'mname') { const n = t.value.trim(); if (n) Studio.putMeta({ name: n.slice(0, 24) }); return; }
    if (f === 'msx' || f === 'msz') { const n = num(); if (n === null) return; const s = Studio.meta.size.slice(); s[f === 'msx' ? 0 : 1] = clamp(Math.round(n), 20, 400); Studio.putMeta({ size: s }); return; }
    if (f.startsWith('th-')) { Studio.putMeta({ theme: { [f.slice(3)]: t.value } }); return; }
    if (f === 'name') { const n = t.value.trim().slice(0, 32); Studio.edit(v => (sdIsPart(v) ? sdWithName(v, n) : v)); return; }
    if (f === 'collide') { Studio.edit(v => { if (sdIsPart(v)) v[8] = t.checked; return v; }); return; }
    const m = /^(p|s|o)([xyz])$/.exec(f);
    if (m) {
      const n = num();
      if (n === null) { this.renderProps(true); return; }
      const ax = 'xyz'.indexOf(m[2]);
      Studio.edit(v => {
        if (m[1] === 'p') { if (sdIsPart(v)) v[ax] = n; else v[m[2]] = n; }
        else if (m[1] === 's') { if (sdIsPart(v)) v[3 + ax] = Math.max(0.01, n); }
        else if (sdIsPart(v)) { const o = (sdOri(v) || [0, 0, 0]).slice(); o[ax] = n; return sdWithOri(v, o); }
        return v;
      });
      return;
    }
    if (f === 'yaw') { const n = num(); if (n !== null) Studio.edit(v => (sdIsPart(v) ? v : Object.assign(v, { yaw: n * Math.PI / 180 }))); }
  },

  // ---------------------------------------------------------------- Explorer
  renderExplorer() {
    const box = this.el && this.el.querySelector('.sd-list');
    if (!box || !Studio.on) return;
    const sel = new Set(Studio.sel), q = this.q || '', mark = new Map();
    for (const w of Studio.who.values()) for (const id of w.sel || []) if (!mark.has(id)) mark.set(id, w.c);
    const parts = [], starts = [];
    let n = 0;
    for (const [id, v] of Studio.view) {
      const isP = sdIsPart(v), name = isP ? (v[10] || (v[9] ? 'Ramp' : (SD_MATS.find(x => x[0] === v[7]) || [0, 'Part'])[1] + ' part')) : SD_SIDES[v.sp].n;
      if (q && !name.toLowerCase().includes(q)) continue;
      if (++n > 400 && !sel.has(id)) continue;
      const row = `<button class="sd-row${sel.has(id) ? ' on' : ''}" data-sd="row" data-id="${id}"${mark.has(id) ? ` style="--wc:${mark.get(id)}"` : ''}>`
        + `${isP ? sduSvg(v[9] ? 'ramp' : 'part') : sduSvg('start')}<span>${escapeHtml(name)}</span><i class="sd-chip" style="background:${isP ? v[6] : SD_SIDES[v.sp].c}"></i>${mark.has(id) ? '<i class="sd-wm"></i>' : ''}</button>`;
      (isP ? parts : starts).push(row);
    }
    box.innerHTML = `<div class="sd-fold">${sduSvg('part')}Workspace <small>${parts.length}</small></div>${parts.join('')}`
      + `<div class="sd-fold">${sduSvg('start')}Starts <small>${starts.length}</small></div>${starts.join('')}${n > 400 ? `<div class="sd-more">${n - 400} more: filter to find them</div>` : ''}`;
    const on = box.querySelector('.sd-row.on');
    if (on && this.scrollSel !== Studio.sel[0]) { this.scrollSel = Studio.sel[0]; on.scrollIntoView({ block: 'nearest' }); }
  },

  // ---------------------------------------------------------------- Properties
  renderProps(force) {
    const box = this.el && this.el.querySelector('.sd-pb');
    if (!box) return;
    if (!force && this.typing() && box.contains(document.activeElement)) return;      // (not while you're typing in it)
    const vals = Studio.sel.map(id => Studio.view.get(id)).filter(Boolean);
    const key = JSON.stringify([Studio.sel, vals, Studio.meta, Studio.live, this.touchOn]);
    if (!force && key === this.propKey) return;
    this.propKey = key;
    const same = f => { const a = vals.map(f); return a.every(x => x === a[0]) ? a[0] : ''; };
    const numIn = (f, v) => `<input class="sd-n" data-f="${f}" value="${v === '' ? '' : sduNum(v)}" placeholder="—">`;
    const row = (label, html) => `<div class="sd-pr"><span>${label}</span><div>${html}</div></div>`;
    if (!vals.length) {
      const m = Studio.meta, parts = [...Studio.view.values()].filter(sdIsPart).length, starts = Studio.view.size - parts;
      box.innerHTML = `<div class="sd-sec">Map</div>${row('Name', `<input class="sd-t" data-f="mname" maxlength="24" value="${escapeHtml(m.name)}">`)}`
        + row('Size', `${numIn('msx', m.size[0])}<b>×</b>${numIn('msz', m.size[1])}`)
        + `<div class="sd-sec">Sky and ground</div>` + row('Sky (top)', `<input type="color" data-f="th-skyTop" value="${m.theme.skyTop}">`)
        + row('Sky (horizon)', `<input type="color" data-f="th-skyHorizon" value="${m.theme.skyHorizon}">`) + row('Ground', `<input type="color" data-f="th-ground" value="${m.theme.ground}">`)
        + `<div class="sd-sec">In the game</div><div class="sd-info">${parts} parts · ${starts} starts<br>${Studio.live ? 'Published: people play it.' : 'Not published yet.'}`
        + `${Studio.base ? `<br>Made from ${escapeHtml((MapStore.built[Studio.base] || {}).name || Studio.base)}: published, it takes its place.` : ''}</div>`
        + (Studio.live ? '<button class="sd-wide no" data-sd="unpub">Take it out of the game</button>' : '')
        + `<button class="sd-wide" data-sd="hist" title="Who changed and published it">${sduSvg('hist')}Map history</button>`
        + `<div class="sd-hint">Nothing selected: these are the map's own settings. ${this.touchOn ? 'Tap' : 'Click'} a part to see its own.</div>`;
      return;
    }
    const parts = vals.filter(sdIsPart), starts = vals.filter(v => !sdIsPart(v));
    let html = `<div class="sd-sec">${vals.length === 1 ? (parts.length ? 'Part' : 'Start') : vals.length + ' selected'}</div>`;
    const px = same(v => (sdIsPart(v) ? v[0] : v.x)), py = same(v => (sdIsPart(v) ? v[1] : v.y)), pz = same(v => (sdIsPart(v) ? v[2] : v.z));
    html += row('Position', `${numIn('px', px)}${numIn('py', py)}${numIn('pz', pz)}`);
    if (parts.length) {
      const P = parts, sameP = f => { const a = P.map(f); return a.every(x => x === a[0]) ? a[0] : ''; };
      html += row('Size', `${numIn('sx', sameP(v => v[3]))}${numIn('sy', sameP(v => v[4]))}${numIn('sz', sameP(v => v[5]))}`);
      // (Roblox's Orientation: degrees round x, y and z, turned y first, then x, then z)
      const ori = i => sameP(v => (sdOri(v) || [0, 0, 0])[i]);
      html += row('Orientation', `${numIn('ox', ori(0))}${numIn('oy', ori(1))}${numIn('oz', ori(2))}`);
      html += row('Turn', `<button class="sd-tg ic" data-sd="turnY" title="A quarter turn round (Ctrl+R)">${sduSvg('turnY')}Round</button>`
        + `<button class="sd-tg ic" data-sd="tipX" title="Tipped over a quarter (Ctrl+T)">${sduSvg('tipX')}Tip</button>`
        + `<button class="sd-tg ic" data-sd="upright" title="Orientation 0, 0, 0">${sduSvg('upright')}Upright</button>`);
      html += row('Name', `<input class="sd-t" data-f="name" maxlength="32" value="${escapeHtml(sameP(v => v[10] || ''))}" placeholder="${P.length > 1 ? '—' : 'Part'}">`);
      const col = sameP(v => v[6]) || '#c4cad2', kind = sameP(v => v[7]), ramp = sameP(v => v[9] || 0);
      html += `<div class="sd-sec">Appearance</div>` + row('Color', `<input type="color" data-f="colorPick" value="${col}"><span class="sd-hex">${sameP(v => v[6]) || 'mixed'}</span>`)
        + `<div class="sd-sw small">${SD_SWATCH.map(c => `<button class="sd-swb" data-sd="pcol" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`
        + `<div class="sd-mats small">${this.matTiles(col, kind).replace(/data-sd="mat"/g, 'data-sd="pmat"')}</div>`;
      html += `<div class="sd-sec">Shape</div>` + row('Shape', ['block', 'ramp'].map(k => `<button class="sd-tg${(k === 'ramp') === !!ramp && ramp !== '' ? ' on' : ''}" data-sd="shape" data-k="${k}">${k === 'block' ? 'Block' : 'Ramp'}</button>`).join(''));
      if (ramp) html += row('Rises toward', ['+x', '-x', '+z', '-z'].map(k => `<button class="sd-tg${ramp === k ? ' on' : ''}" data-sd="rise" data-k="${k}">${k.toUpperCase()}</button>`).join(''));
      const cc = sameP(v => v[8]);
      html += `<div class="sd-sec">Behavior</div>` + row('Can collide', `<label class="sd-ck"><input type="checkbox" data-f="collide"${cc === true ? ' checked' : ''}><i></i>${cc === '' ? 'mixed' : cc ? 'Yes' : 'No: you walk through it'}</label>`);
    }
    if (starts.length) {
      const sp = starts.every(s => s.sp === starts[0].sp) ? starts[0].sp : '';
      html += `<div class="sd-sec">Start</div>` + row('Side', Object.entries(SD_SIDES).map(([k, s]) => `<button class="sd-tg side${sp === k ? ' on' : ''}" data-sd="side" data-k="${k}" style="--sc:${s.c}">${s.n.split(' ')[0]}</button>`).join(''));
      const yaw = starts.every(s => s.yaw === starts[0].yaw) ? Math.round(starts[0].yaw * 180 / Math.PI) : '';
      html += row('Facing', `<input class="sd-n" data-f="yaw" value="${yaw}" placeholder="—"><b>°</b>`);
    }
    html += `<div class="sd-hint">${this.touchOn ? 'Drag the handles (Move, Scale, Rotate), or type here. A part slopes at any angle: Orientation, or the Rotate rings.'
      : 'Drag the handles (Move, Scale, Rotate), or type here. Ctrl+R turns it round, Ctrl+T tips it over, Ctrl+L: the handles along its own sides.'}</div>`;
    box.innerHTML = html;
  },

  // ---------------------------------------------------------------- Team, tags, status
  renderWho() {
    const box = this.el && this.el.querySelector('.sd-team');
    if (!box) return;
    const me = `<div class="sd-av me" style="--wc:${Studio.me}" title="You"><img src="${UI.headshot(G.player)}" alt=""><span>You</span></div>`;
    box.innerHTML = '<div class="sd-th">Team</div>' + me + [...Studio.who.values()].map(w => `<button class="sd-av" data-sd="who" data-id="${w.id}" style="--wc:${w.c}" title="${escapeHtml(w.name)}: go to their camera">`
      + `<img src="${UI.headshot({ colors: w.colors })}" alt=""><span>${escapeHtml(w.name)}</span></button>`).join('');
    this.status();
  },
  makeTag(w) {
    const layer = this.el.querySelector('.sd-tags'), t = document.createElement('div');
    t.className = 'sd-tag';
    t.style.setProperty('--wc', w.c);
    t.textContent = w.name;
    const s = document.createElement('div');
    s.className = 'sd-tag sel';
    s.style.setProperty('--wc', w.c);
    s.textContent = w.name;
    layer.append(t, s);
    w.stag = s;
    const both = { remove() { t.remove(); s.remove(); }, el: t };
    return both;
  },
  /** the others' names over their cameras and over what they've selected */
  placeTags() {
    const v = Studio._v, z = UI.scale || 1, cam = World.camera;
    const put = (el, x, y, z3) => {
      v.set(x, y, z3).project(cam);
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.display = on ? '' : 'none';
      if (on) el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth / z).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight / z).toFixed(1)}px) translate(-50%, -100%)`;
    };
    for (const w of Studio.who.values()) {
      if (!w.tag) continue;
      if (w.at && w.mesh.visible) put(w.tag.el, w.at.x, w.at.y + 0.8, w.at.z); else w.tag.el.style.display = 'none';
      const bx = w.sel && w.sel.length ? Studio.boxOf(w.sel) : null;
      if (bx) put(w.stag, bx.c.x, bx.hi.y + 0.3, bx.c.z); else w.stag.style.display = 'none';
    }
    // (the touch pad and the hints follow the control scheme: a phone's, or a mouse's)
    if (this.touchOn !== (Input.scheme === 'touch')) this.touch();
  },
  /** a question in the middle of the screen: Cancel, or ok (fn) */
  ask(text, ok, fn, danger) {
    const box = document.createElement('div');
    box.className = 'sd-ask';
    box.innerHTML = `<div class="sd-askb"><div class="sd-askt">${escapeHtml(text)}</div><div class="sd-askr"><button class="sd-ab">Cancel</button><button class="sd-ab go${danger ? ' no' : ''}">${escapeHtml(ok)}</button></div></div>`;
    const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 150); };
    box.querySelector('.sd-ab').onclick = () => { close(); Sfx.play('click', 0.4); };
    box.querySelector('.sd-ab.go').onclick = () => { close(); fn(); };
    box.addEventListener('click', e => { if (e.target === box) close(); });
    box.addEventListener('keydown', e => e.stopPropagation());
    document.body.appendChild(box);
    Sfx.play('click', 0.5);
  },
  toastWho(w, what) { UI.toast(`${w.name} ${what} the edit.`); },
  flash(text) { UI.toast(text); },
  status() {
    const box = this.el && this.el.querySelector('.sd-stat');
    if (!box || !Studio.on) return;
    const n = Studio.who.size + 1;
    box.innerHTML = `<span class="sd-sv${Studio.saved ? '' : ' busy'}">${Studio.saved ? 'Saved' : 'Saving…'}</span><span>${n === 1 ? 'Only you editing' : n + ' editing'}</span>`
      + `<span>${Studio.sel.length ? Studio.sel.length + ' selected' : 'Nothing selected'}</span><span>Snap ${Studio.snap ? Studio.snap + ' m' : 'off'} · Turn ${Studio.turnSnap ? Studio.turnSnap + '°' : 'any angle'}${Studio.local ? ' · Local' : ''}</span>`
      + (this.touchOn ? '<span class="sd-keys">Drag: look · Left thumb: fly · Two fingers: pinch to fly in and out, slide to move · Tap: select · Tap twice: look at it</span>'
        : '<span class="sd-keys">Right-drag: look · WASD: fly · Q/E: down/up · Shift: slow · Wheel: in/out · F: look at it</span>');
  },
  /** a box being dragged on nothing (null: gone) */
  marquee(x0, y0, x1, y1) {
    const m = this.el && this.el.querySelector('.sd-mq');
    if (!m) return;
    if (x0 === null || x0 === undefined) { m.classList.add('hidden'); return; }
    const z = UI.scale || 1;
    m.classList.remove('hidden');
    Object.assign(m.style, { left: Math.min(x0, x1) / z + 'px', top: Math.min(y0, y1) / z + 'px', width: Math.abs(x1 - x0) / z + 'px', height: Math.abs(y1 - y0) / z + 'px' });
  },
  /** the angle a Rotate drag has turned, by the pointer (deg null: gone) */
  turnTip(deg, x, y) {
    const t = this.el && this.el.querySelector('.sd-tip');
    if (!t) return;
    if (deg === null || deg === undefined) { t.classList.add('hidden'); return; }
    const z = UI.scale || 1, d = Math.round(deg * 10) / 10;
    t.textContent = (d > 0 ? '+' : '') + d + '°';
    t.style.left = (x / z + 18) + 'px'; t.style.top = (y / z - 30) + 'px';
    t.classList.remove('hidden');
  },
  testing(on) {
    document.body.classList.toggle('sd-testing', on);
    const t = this.el.querySelector('.sd-test');
    if (t) t.classList.toggle('hidden', !on);
    if (t) t.querySelector('small').textContent = this.touchOn ? '' : 'Esc';
  },

  // ---------------------------------------------------------------- touch (their answer, 2026-12-17: phones too)
  /** the touch pad, the hints and the stick shown as the control scheme is (Input.scheme: touch, or a mouse's) */
  touch() {
    this.touchOn = Input.scheme === 'touch';
    document.body.classList.toggle('sd-touch', this.touchOn);
    if (!this.touchOn && this.panelsHidden) this.setPanels(false);
    this.renderPad();
    this.status();
    this.renderProps(true);
  },
  renderPad() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-tp]').forEach(b => {
      const k = b.dataset.tp;
      b.classList.toggle('on', (k === 'multi' && Studio.tMulti) || (k === 'box' && Studio.tBox) || (k === 'panels' && this.panelsHidden));
    });
  },
  /** a touch pad button down (on: true) or let go */
  tpad(b, on, e) {
    const k = b.dataset.tp;
    if (k === 'up' || k === 'down') {
      if (on) { try { b.setPointerCapture(e.pointerId); } catch (err) { /* (gone) */ } }
      b.classList.toggle('on', on);
      Studio.tUpDown = on ? (k === 'up' ? 1 : -1) : 0;
      return;
    }
    if (on || e.type !== 'pointerup') return;          // (a toggle or a press: on letting go, once)
    if (k === 'multi') Studio.tMulti = !Studio.tMulti;
    else if (k === 'box') Studio.tBox = !Studio.tBox;
    else if (k === 'look') { if (Studio.sel.length) Studio.focus(); else UI.toast('Select something first.'); }
    else if (k === 'panels') this.setPanels(!this.panelsHidden);
    this.renderPad();
    Sfx.play('click', 0.4);
  },
  /** Explorer and Properties out of the way (a phone's screen is small), or back */
  setPanels(hide) {
    this.panelsHidden = !!hide;
    document.body.classList.toggle('sd-nopanels', this.panelsHidden);
    this.renderPad();
  },
  /** the fly stick under the left thumb, drawn as the game's (mobile.js drawStick; f null: gone) */
  drawStick(f) {
    const S = this.stk;
    if (!S) return;
    if (!f) { S.el.classList.remove('on'); for (const d of S.dots) { d._a = 0; d.style.opacity = 0; } return; }
    S.el.classList.add('on');
    Mobile.drawStick.call(S, f);
  }
};
