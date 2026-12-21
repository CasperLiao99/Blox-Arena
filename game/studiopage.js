/* =====================================================================
   studiopage.js — the Map Studio's own page, the website's (their ask,
   2026-12-17: "I want the edit maps is in website's create section and
   not in game"). Create (site.js) opens /studio?map=<id> (?new=<name>: a
   new map), in a tab of its own as Roblox's Create opens Studio. This
   page runs the game's engine but no game: it says hello to the server
   as a studio (server.js studioHello), so it joins no server, nobody sees
   you in one, and your game open somewhere else isn't taken over by it.
   It opens the map at once; Exit goes back to Create. It draws the maps'
   pictures Create shows: the open one's (as it's opened, published and
   left) and the game's own ones nobody's drawn yet.
   ===================================================================== */
'use strict';

const STUDIO_PAGE = /^\/studio\/?$/.test(location.pathname);
const SP_PIC = [512, 288];           // a map's picture (Create's cards), 16:9
const SP_ID = /^[a-z0-9_-]{1,24}$/;

const StudioPage = {
  on: STUDIO_PAGE,
  el: null, want: null, reopen: null, lostOn: false, pics: {}, built: [], picBusy: false,

  /** at the start (Boot.start): the page's own look, what to open */
  init() {
    if (!this.on) return;
    document.body.classList.add('sd-page');
    document.title = 'Map Studio';
    const el = this.el = document.createElement('div');
    el.id = 'sd-gate'; el.className = 'hidden';
    document.body.appendChild(el);
    const q = new URLSearchParams(location.search), id = q.get('map'), nm = q.get('new');
    this.wantOrig = !!(id && q.get('orig') === '1');          // (the website's History, Original: restored once it's open, studio.js onOpen)
    if (id && SP_ID.test(id)) this.want = { id };
    else if (nm && nm.trim()) this.want = { name: nm.trim().replace(/\s+/g, ' ').slice(0, 24) };
    // (changes not at the server yet: the browser asks first, as for any page with unsaved work)
    addEventListener('beforeunload', e => { if (Studio.on && Studio.pend && Studio.pend.length && !this.going) { e.preventDefault(); e.returnValue = ''; } });
  },
  /** the engine's ready (Boot.start): online, as a studio */
  start() {
    if (!this.want) { this.gate('No map to open', 'Open a map from Create, on the website.', '/create', 'Go to Create'); return; }
    if (!Account.token) { this.gate('Log in first', 'The Map Studio is for the Owner and admins: log in on the website, then open a map from Create.', '/login', 'Log in'); return; }
    this.wait('Opening the Map Studio…');
    Net.start();
  },
  /** what's showing over the page: a message and a way on */
  gate(title, text, href, label) {
    this.el.innerHTML = `<div class="sdg-b"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p>${href ? `<a href="${href}">${escapeHtml(label)}</a>` : ''}</div>`;
    this.el.classList.remove('hidden');
  },
  wait(text) {
    this.el.innerHTML = `<div class="sdg-b"><div class="sdg-spin"></div><p style="margin:0">${escapeHtml(text)}</p></div>`;
    this.el.classList.remove('hidden');
  },
  hide() { this.el.classList.add('hidden'); },

  // ---------------------------------------------------------------- the server
  /** let in (studio_ok): the map opened (again, after the link dropped) */
  onOk(m) {
    this.pics = m.pics && typeof m.pics === 'object' ? m.pics : {};
    this.built = Array.isArray(m.built) ? m.built.filter(id => SP_ID.test(id)) : [];
    this.lostOn = false;
    if (this.reopen) { this.wait('Opening the map again…'); Studio.open(this.reopen); return; }
    const w = this.want;
    if (w.id) {
      const m0 = this.builtMap(w.id);
      // (one of the game's own: as it is, if nobody's edited it yet; the server keeps the draft there is)
      Studio.open(w.id, m0 ? Studio.initFrom(m0) : null);
      this.wait(`Opening ${m0 ? m0.name : 'the map'}…`);
      return;
    }
    const id = 'c' + Math.random().toString(36).slice(2, 9);
    Studio.open(id, Studio.initNew(w.name));
    this.want = { id };
    try { history.replaceState(null, '', '/studio?map=' + id); } catch (e) { /* (a reload makes another) */ }
    this.wait(`Making ${w.name}…`);
  },
  /** not let in (studio_no): not logged in, or not the Owner or an admin */
  onNo(m) {
    Net.wanted = false;
    if (m.why === 'login') this.gate('Log in first', 'The Map Studio is for the Owner and admins: log in on the website, then open a map from Create.', '/login', 'Log in');
    else this.gate('For the Owner and admins', 'Only the Owner and admins can make and edit maps.', '/home', 'Back to Home');
  },
  /** the game's own map with that id (an arena, the lobby, the Shooting Range), or null */
  builtMap(id) { return MapStore.built[id] || (id === 'lobby' ? MAPS.lobby : id === 'range' ? MAPS.range : null); },
  /** the map's open (Studio.enter) */
  opened() {
    this.hide();
    this.reopen = null;
    document.title = `${Studio.meta.name} - Map Studio`;
    clearTimeout(this.picT);
    this.picT = setTimeout(() => this.picOf(Studio.id).then(() => this.fillBuilt()), 1200);
  },
  /** it couldn't be opened (an sd_err before it was) */
  fail(text) { if (!Studio.on) this.gate('Couldn\'t open the map', text, '/create', 'Back to Create'); },
  /** the link dropped (Net.onClose): back in, and the map open again, when it's back */
  lost() {
    if (Net.kicked || !Net.wanted) return;
    if (Studio.on) this.reopen = Studio.id;
    this.lostOn = true;
    this.wait('Lost the connection to the server. Reconnecting…');
  },
  /** out of the map (Studio.leave): back to Create, unless the link dropped (it opens again then); why: what to say first */
  left(why) {
    if (this.lostOn) return;
    if (why) { this.gate('The map\'s gone', why, '/create', 'Back to Create'); return; }
    this.go('/create');
  },
  /** Exit: the map's picture as it is now, then out */
  async exit() {
    if (this.going) return;
    this.wait('Saving…');
    await Promise.race([this.picOf(Studio.id), new Promise(r => setTimeout(r, 1500))]);
    Studio.leave();
  },
  go(href) { this.going = true; location.href = href; },

  // ---------------------------------------------------------------- the maps' pictures (Create's cards)
  /** a map's picture drawn and sent: the open one as it is now, or one of the game's own */
  async picOf(id) {
    if (!Net.online || !id) return;
    const def = Studio.on && id === Studio.id ? Studio.def() : this.builtMap(id);
    if (!def || !def.boxes) return;
    let d = null;
    try { d = UI.makeMapThumb(def, SP_PIC[0], SP_PIC[1], 'image/jpeg'); } catch (e) { return; }
    if (typeof d === 'string' && d.length < 250000) { Net.send({ t: 'sd_pic', id, d }); this.pics[id] = Date.now(); }
  },
  /** the game's own maps with no picture yet: one at a time, a moment apart (nothing else waits on them) */
  async fillBuilt() {
    if (this.picBusy) return;
    this.picBusy = true;
    for (const id of this.built) {
      if (this.pics[id] || !this.builtMap(id) || !Net.online) continue;
      await new Promise(r => setTimeout(r, 700));
      if (Studio.testing) continue;
      await this.picOf(id);
    }
    this.picBusy = false;
  }
};
