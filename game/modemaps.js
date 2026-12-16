/* =====================================================================
   modemaps.js — which maps each game mode votes on (their ask, 2026-12-16:
   "distinguish which gamemode can use which map like bigger map for more
   players ... each gamemode can use any map and admin can choose which map
   can be in which gamemode"). Any map can go in any mode. Until an admin
   says otherwise the bigger modes get the bigger maps (MODE_MAP_DEFAULTS:
   Foundry, the big one, for 4v4, 5v5 and FFA). The Owner and admins change
   it in Admin Tools > Maps for Each Mode: a row for each mode, a card for
   each map, lit = in that mode's vote. Save sends it to the server
   (server.js modeMaps), which keeps it and tells every game. A match keeps
   the list it started with (the server's 'mstart' carries it), so a change
   made during a vote doesn't move that vote's cards.
   ===================================================================== */
'use strict';

const MODE_MAP_DEFAULTS = {
  '1v1': ['arena', 'docks', 'plaza', 'courtyard'],
  '2v2': ['arena', 'docks', 'plaza', 'courtyard'],
  '3v3': ['arena', 'docks', 'plaza', 'courtyard', 'foundry'],
  '4v4': ['docks', 'plaza', 'foundry'],
  '5v5': ['foundry', 'plaza'],
  '1v1v1': ['arena', 'docks', 'plaza', 'courtyard'],
  '2v2v2': ['docks', 'plaza', 'courtyard', 'foundry'],
  ffa: ['foundry', 'docks', 'plaza']
};

const ModeMaps = {
  lists: null,       // the server's: { mode id: [map ids] } (a mode not in it, or null: its default)
  el: null,
  pend: null,        // the panel's lists, not saved yet

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'modemaps'; el.className = 'hidden';
    document.body.appendChild(el);
    el.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); });
    el.addEventListener('mousedown', e => { this.downOff = e.target === el; });
    el.addEventListener('click', e => {
      if (e.target === el && this.downOff) { this.close(); return; }
      this.downOff = false;
      const b = e.target.closest('[data-mm]');
      if (b) this.act(b.dataset.mm, b);
    });
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || G.uiOpen !== 'modemaps') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.close();
    }, true);
  },

  /** a mode's map ids. given: a match's own list (the server's, as it started: null = the defaults);
      none given: the list now */
  ids(id, given) {
    if (Array.isArray(given)) return given;
    const l = given === undefined && this.lists && this.lists[id];
    return Array.isArray(l) ? l : MODE_MAP_DEFAULTS[id] || MAPS.arenas.map(m => m.id);
  },
  /** a mode's maps (st: the station or its id), the ones this game knows; none: every map */
  of(st, given) {
    const id = typeof st === 'string' ? st : st && st.id;
    // (a map from the Map Studio this game hasn't fetched yet keeps its place: the vote's numbers are the server's)
    const out = this.ids(id, given).map(k => MAPS.byId[k] || (MapStore.list.some(e => e.id === k) ? MapStore.stub(k) : null)).filter(Boolean);
    return out.length ? out : MAPS.arenas.slice();
  },
  /** the server's lists: when you join a server, and whenever an admin saves them */
  onNet(m, by) {
    this.lists = m && typeof m === 'object' ? m : null;
    if (by && Account.isAdmin()) UI.toast(`${by} changed the maps for each mode.`);
    if (G.uiOpen === 'modemaps' && !this.dirty) { this.pend = this.copy(); this.render(); }
  },
  copy() {
    const out = {};
    for (const id of MODE_IDS) out[id] = this.ids(id).slice();
    return out;
  },

  // ---------------------------------------------------------------- the panel (admins)
  open() {
    if (!Account.isAdmin()) return;
    if (G.uiOpen && G.uiOpen !== 'modemaps') { UI.toast('Close what\'s open first.'); return; }
    G.uiOpen = 'modemaps';
    Input.unlock();
    this.pend = this.copy(); this.dirty = false;
    this.render();
    clearTimeout(this.hideT);
    this.el.classList.remove('hidden', 'fading');
    Sfx.play('click', 0.6);
  },
  close() {
    if (G.uiOpen === 'modemaps') G.uiOpen = null;
    if (this.el.classList.contains('hidden')) return;
    this.el.classList.add('fading');
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => { this.el.classList.add('hidden'); this.el.classList.remove('fading'); }, 160);
    if (G.state === 'match' || G.state === 'range' || (G.state === 'lobby' && G.player && !G.player.unarmed)) Input.lock();
    Sfx.play('click', 0.5);
  },
  render() {
    const name = id => { const st = stationOf(id); return id === 'ffa' ? 'Free For All' : st ? st.label : id; };
    const who = id => { const st = stationOf(id); return st ? (st.ffa ? 'up to 12' : st.teams.reduce((a, b) => a + b, 0)) + ' players' : ''; };
    const rows = MODE_IDS.map(id => {
      const on = this.pend[id] || [];
      const cards = MAPS.arenas.map(m => `<button class="mm-map${on.includes(m.id) ? ' on' : ''}" data-mm="t" data-mode="${id}" data-map="${m.id}" title="${on.includes(m.id) ? 'In' : 'Not in'} ${escapeHtml(name(id))}">`
        + `<img src="${UI.mapThumbs[m.id] || ''}" alt="" draggable="false"><span class="mm-nm">${escapeHtml(m.name)}</span><span class="mm-sz">${m.size[0]}×${m.size[1]}</span>`
        + `<i class="mm-tick"><svg viewBox="0 0 24 24"><path d="${ADM_TICK}"/></svg></i></button>`).join('');
      return `<div class="mm-row"><div class="mm-mode"><b>${escapeHtml(name(id))}</b><span>${who(id)} · ${on.length} map${on.length === 1 ? '' : 's'}</span></div><div class="mm-maps">${cards}</div></div>`;
    }).join('');
    this.el.innerHTML = `<div class="mm-panel"><button class="at-x" data-mm="x" title="Close"><svg viewBox="0 0 24 24"><path d="${ADM_ICONS.x}"/></svg></button>`
      + `<div class="at-h">${admBug()}Maps for Each Mode</div><div class="mm-sub">A lit map is in that mode's vote. Any map can go in any mode; each mode needs one at least.</div>`
      + `<div class="mm-list">${rows}</div><div class="mm-foot"><span class="mm-err"></span>`
      + `<button class="mm-btn grey" data-mm="def">Defaults</button><button class="mm-btn grey" data-mm="x">Cancel</button><button class="mm-btn go" data-mm="save">Save</button></div></div>`;
    this.el.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.35)));
  },
  act(k, b) {
    if (k === 'x') { this.close(); return; }
    if (k === 't') {
      const l = this.pend[b.dataset.mode], i = l.indexOf(b.dataset.map);
      if (i >= 0) l.splice(i, 1);
      else l.splice(MAPS.arenas.filter(m => l.includes(m.id) || m.id === b.dataset.map).findIndex(m => m.id === b.dataset.map), 0, b.dataset.map);   // (in the maps' own order)
      this.dirty = true;
      const scroll = this.el.querySelector('.mm-list').scrollTop;
      this.render();
      this.el.querySelector('.mm-list').scrollTop = scroll;
      Sfx.play('click', 0.45);
      return;
    }
    if (k === 'def') {
      for (const id of MODE_IDS) this.pend[id] = (MODE_MAP_DEFAULTS[id] || []).slice();
      this.dirty = true; this.render(); Sfx.play('click', 0.5);
      return;
    }
    if (k === 'save') {
      const empty = MODE_IDS.filter(id => !(this.pend[id] || []).length);
      const err = this.el.querySelector('.mm-err');
      if (empty.length) { err.textContent = `Pick a map for ${empty.map(id => (stationOf(id) || {}).label || id).join(', ')}.`; Sfx.play('empty', 0.5); return; }
      if (!Net.online) { err.textContent = 'You\'re offline: it saves on the server.'; Sfx.play('empty', 0.5); return; }
      Net.send({ t: 'modemaps', m: this.pend });
      Sfx.play('equip', 0.6);
      this.dirty = false;
      this.close();
      UI.toast('Saved: the next matches vote on these maps.');
    }
  }
};
