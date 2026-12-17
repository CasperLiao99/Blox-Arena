/* =====================================================================
   modemaps.js — which maps each game mode votes on (their ask, 2026-12-16:
   "distinguish which gamemode can use which map like bigger map for more
   players ... each gamemode can use any map and admin can choose which map
   can be in which gamemode"). Any map can go in any mode. Until an admin
   says otherwise the bigger modes get the bigger maps (MODE_MAP_DEFAULTS:
   Foundry, the big one, for 4v4, 5v5 and FFA; server.js reads them from
   here). The Owner and admins change it on the website (their ask,
   2026-12-17: Create > Maps for Each Mode, site.js), which tells the server
   (server.js modeMaps); it keeps it and tells every game. A match keeps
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
  }
};
