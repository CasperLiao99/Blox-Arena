/* =====================================================================
   mapstore.js — the maps made in the Map Studio and published (studio.js;
   server.js, Map Studio). The server says which there are (welcome's cm,
   and cmaps whenever one is published or taken back); this game fetches
   each one it hasn't got at that version (cmap) and keeps a copy in this
   browser, so next time it's there at once, offline too. A published map
   with a built-in one's id (arena, docks...) takes its place in the game;
   taken back, the built-in one comes back. Which modes vote on a new map:
   the admins' call (Maps for Each Mode, on the website's Create: site.js;
   modemaps.js keeps the lists).
   ===================================================================== */
'use strict';

const CMAP_LS = 'bloxarena.cmap.', CMAP_LIST_LS = 'bloxarena.cmaps';
const CMAP_PLACES = ['lobby', 'range'];      // (places, not arenas: published, theirs takes the place's. place())

const MapStore = {
  list: [],               // the server's: [{ id, name, rev, by, at, base }]
  built: {},              // the built-in maps as this game made them (maps.js): id -> def, to put back

  init() {
    for (const m of MAPS.arenas) this.built[m.id] = m;
    for (const id of CMAP_PLACES) this.built[id] = MAPS[id];
    this.files();
    // (this browser's copies, there at once: the server's list, when it comes, says what's still published)
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(CMAP_LIST_LS) || '[]'); } catch (e) { ids = []; }
    if (!Array.isArray(ids)) ids = [];
    for (const e of ids) { const d = e && this.cached(e.id); if (d && this.same(d, e)) this.install(d); }
    this.list = ids.filter(e => e && this.mapOf(e.id) && this.mapOf(e.id).custom);
  },
  /** the maps folder's maps (their ask, 2026-12-21: exported from the Map Studio and saved in the game's folder, game/maps/<id>.json:
      server.js MAP_FILES): each the game's own from now on, in place of the one maps.js makes with its id (or a new one).
      Kept with the Studio's own items (studio), so a draft made from it starts exactly as it was exported */
  files() {
    const F = typeof MAP_FILES === 'object' && MAP_FILES ? MAP_FILES : {};
    for (const id of Object.keys(F)) {
      const f = F[id], d = f && f.def;
      if (!d || !/^[a-z0-9_-]{1,24}$/.test(id)) continue;
      const def = CMAP_PLACES.includes(id) ? this.place(Object.assign({}, d, { id })) : this.norm(Object.assign({}, d, { id }));
      if (!def) continue;
      Object.assign(def, { custom: false, file: true, studio: f.studio || null, rev: 0, at: +f.at || 0, by: f.by || '' });
      if (CMAP_PLACES.includes(id)) { delete def.base; MAPS[id] = def; }
      else {
        def.base = null;
        const i = MAPS.arenas.findIndex(m => m.id === id);
        if (i >= 0) MAPS.arenas[i] = def; else MAPS.arenas.push(def);
        MAPS.byId[id] = def;
      }
      this.built[id] = def;
    }
  },
  /** the map the game has under that id now: an arena, or a place (the lobby, the range) */
  mapOf(id) { return CMAP_PLACES.includes(id) ? MAPS[id] : MAPS.byId[id]; },
  cached(id) { try { return JSON.parse(localStorage.getItem(CMAP_LS + id) || 'null'); } catch (e) { return null; } },
  saveIds() { try { localStorage.setItem(CMAP_LIST_LS, JSON.stringify(this.list.map(e => ({ id: e.id, rev: e.rev, at: e.at })))); } catch (e) { /* full: fetched again next time */ } },
  /** a copy (d) is the one the list (e) says: its version and when it was published (taken out and published again, a map
      could once start again at version 1, so a copy kept from before looked current: the time tells them apart) */
  same(d, e) { return !!d && !!e && d.rev === e.rev && (+d.at || 0) === (+e.at || 0); },

  /** the server's list (welcome: m.cm; cmaps: m.l, with who published or took back which) */
  onList(list, m) {
    if (!Array.isArray(list)) return;
    this.list = list.filter(e => e && typeof e.id === 'string' && /^[a-z0-9_-]{1,24}$/.test(e.id));
    for (const e of this.list) {
      const have = this.mapOf(e.id);
      if (have && have.custom && this.same(have, e)) continue;
      const d = this.cached(e.id);
      if (d && this.same(d, e)) this.install(d);
      else Net.send({ t: 'cmap', id: e.id });
    }
    for (const g of MAPS.arenas.slice()) if (g.custom && !this.list.some(e => e.id === g.id)) this.uninstall(g.id);
    for (const id of CMAP_PLACES) if (MAPS[id].custom && !this.list.some(e => e.id === id)) this.uninstall(id);
    this.saveIds();
    // (the map open in the Studio: published just now, or taken back)
    const live = !!Studio.id && this.list.some(e => e.id === Studio.id);
    if (Studio.on && live !== Studio.live) { Studio.live = live; Studio.dirty = true; }
    if (m && m.by && Account.isAdmin()) {
      const e = m.pub && this.list.find(x => x.id === m.pub);
      if (e) UI.toast(`${m.by} published ${e.name}.`);
      else if (m.unpub) UI.toast(`${m.by} took a map back out of the game.`);
    }
  },
  /** a published map arrived (cmap) */
  onMap(m) {
    const d = m && m.def;
    if (!d || d.id !== m.id || !this.list.some(e => e.id === d.id && this.same(d, e))) return;
    try { localStorage.setItem(CMAP_LS + d.id, JSON.stringify(d)); } catch (e) { /* full: fetched again next time */ }
    this.install(d);
    this.saveIds();
  },
  /** a published map in the game's maps (MAPS.arenas, MAPS.byId), in the built-in one's place if it has its id */
  install(d) {
    if (d && CMAP_PLACES.includes(d.id)) { const pl = this.place(d); if (pl) { MAPS[d.id] = pl; this.placeChanged(d.id); } return; }
    const def = this.norm(d);
    if (!def) return;
    const i = MAPS.arenas.findIndex(m => m.id === def.id);
    if (i >= 0) MAPS.arenas[i] = def; else MAPS.arenas.push(def);
    MAPS.byId[def.id] = def;
    UI.makeMapThumb(def);
  },
  uninstall(id) {
    if (CMAP_PLACES.includes(id)) {
      MAPS[id] = this.built[id];
      try { localStorage.removeItem(CMAP_LS + id); } catch (e) { /* ignore */ }
      this.placeChanged(id);
      return;
    }
    const b = this.built[id], i = MAPS.arenas.findIndex(m => m.id === id);
    if (b) { if (i >= 0) MAPS.arenas[i] = b; MAPS.byId[id] = b; UI.makeMapThumb(b); }
    else { if (i >= 0) MAPS.arenas.splice(i, 1); delete MAPS.byId[id]; }
    try { localStorage.removeItem(CMAP_LS + id); } catch (e) { /* ignore */ }
  },
  /** a published map not here yet (its def on its way): its place in a vote; a match on it waits for it (Match.start) */
  stub(id) {
    const e = this.list.find(x => x.id === id) || { name: 'New map' };
    return { id, name: e.name, missing: true, size: [80, 80], boxes: [], theme: { skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' },
      spawns: { a: [{ x: 0, y: 0, z: -10, yaw: Math.PI }], b: [{ x: 0, y: 0, z: 10, yaw: 0 }], ffa: [{ x: 0, y: 0, z: 0, yaw: 0 }] }, exits: [], waypoints: [[0, 0]], open: true };
  },
  /** a place as published (the lobby, the Shooting Range, their ask 2026-12-17/18 "edit the lobby"): the parts, sky and
      ground its editors made, with what the game keeps of the place itself: where the lobby's walkers go and its door
      (bots.js), the range's firing line (range.js), its light. Open (no edge: Invisible Walls, parts, are it). Where people
      appear: its first start, if it has one; if not, the place's own spot */
  place(d) {
    const b = this.built[d.id];
    if (!b || !Array.isArray(d.boxes)) return null;
    const st = (Array.isArray(d.starts) ? d.starts : []).find(s => s && Number.isFinite(s.x) && Number.isFinite(s.z));
    return Object.assign({}, b, {
      boxes: d.boxes, ids: Array.isArray(d.ids) ? d.ids : null, cams: Array.isArray(d.cams) ? d.cams : null, loose: Array.isArray(d.loose) ? d.loose : null, theme: Object.assign({}, b.theme, d.theme || {}), open: true,
      size: Array.isArray(d.size) && d.size.length === 2 ? [+d.size[0] || b.size[0], +d.size[1] || b.size[1]] : b.size,
      spawn: st ? { x: st.x, y: +st.y || 0, z: st.z, yaw: +st.yaw || 0 } : b.spawn,
      custom: true, rev: d.rev | 0, at: +d.at || 0, by: d.by || '', base: d.id,
      ui: Array.isArray(d.ui) ? d.ui : null, rigs: Array.isArray(d.rigs) ? d.rigs : null, light: d.light && typeof d.light === 'object' ? d.light : null, studio: null, file: false,
      tree: d.tree && typeof d.tree === 'object' ? d.tree : null, start: d.start && typeof d.start === 'object' ? d.start : null          // (its scripts and what they go by: rbx_game.js)
    });
  },
  /** a place published or put back: if you're in it, its parts change round you (the lobby's queues and screens, the
      range's targets, stay as they are) */
  placeChanged(id) {
    if (G.state === id && World.def && World.def.id === id) { World.swapBoxes(MAPS[id]); Rigs.spawn(MAPS[id]); Inst.setScreen(MAPS[id].ui); }
  },
  /** what the game needs of a map, filled in where a published one hasn't it */
  norm(d) {
    if (!d || typeof d.id !== 'string' || !Array.isArray(d.boxes) || !Array.isArray(d.size)) return null;
    const sp = d.spawns || {};
    const list = l => (Array.isArray(l) ? l.filter(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)).map(s => ({ x: s.x, y: +s.y || 0, z: s.z, yaw: +s.yaw || 0 })) : []);
    const a = list(sp.a), b = list(sp.b), c = list(sp.c), y = list(sp.d);
    if (!a.length || !b.length) return null;
    const ffa = list(sp.ffa);
    // (no Rigs in a match, nor what's in one: a sword in its hand. Those parts are the last of its boxes: server.js sdDef. loose: its Attachments that are in no part)
    const n = d.inRigs > 0 ? Math.max(0, d.boxes.length - d.inRigs) : d.boxes.length, loose = Array.isArray(d.loose) ? d.loose.filter(l => l && l.rig === undefined) : [];
    const out = { id: d.id, name: String(d.name || d.id).slice(0, 24), size: [+d.size[0] || 80, +d.size[1] || 80], boxes: n < d.boxes.length ? d.boxes.slice(0, n) : d.boxes, ids: Array.isArray(d.ids) ? d.ids.slice(0, n) : null, cams: Array.isArray(d.cams) ? d.cams : null, loose: loose.length ? loose : null,
      theme: Object.assign({ skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' }, d.theme || {}),
      spawns: { a, b, ffa: ffa.length ? ffa : a.concat(b) }, exits: Array.isArray(d.exits) ? d.exits : [],
      waypoints: Array.isArray(d.waypoints) && d.waypoints.length ? d.waypoints : [[0, 0]], custom: true, rev: d.rev | 0, at: +d.at || 0, by: d.by || '', base: d.base || null,
      open: !!d.open,      // (a Studio map has no edge of its own: its builders' Invisible Walls are it. world.js load)
      ui: Array.isArray(d.ui) ? d.ui : null, rigs: Array.isArray(d.rigs) ? d.rigs : null, light: d.light && typeof d.light === 'object' ? d.light : null,
      tree: d.tree && typeof d.tree === 'object' ? d.tree : null, start: d.start && typeof d.start === 'object' ? d.start : null,          // (its scripts: rbx_game.js)
      pcam: d.pcam && typeof d.pcam === 'object' ? d.pcam : null };          // (the Studio's camera as it was published: its picture's, ui.js)     // (its ScreenGuis, its Rigs: instances.js, rigs.js)
    if (c.length) out.spawns.c = c;
    if (y.length) out.spawns.d = y;          // (yellow: a fourth side's start, from the Map Studio)
    return out;
  }
};
