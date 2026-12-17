/* =====================================================================
   menus.js — the lobby's menu bar and the screens it opens (their
   Rivals video's layout, 2026-12-08, in their own UI style): Play,
   Backpack, Weapons, Tasks, Shop, Pass, Settings; the buy check; the
   login reward that pops up once a day (the Weapons menu is armory.js's).
   What's owned and earned is
   progress.js's, cubes are tasks.js's, real money is account.js's.
   ===================================================================== */
'use strict';

const MB_ICONS = {
  play: 'M8 5v14l11-7z',
  backpack: 'M9 2h6v2.2A5 5 0 0 1 20 9v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a5 5 0 0 1 5-4.8V2zm2 2.1h2V4h-2zM7 13v5h10v-5zm2 1.5h6V16H9z',
  weapons: 'M2 8h15l1-1h3v4h-4l-1 1.6h-3.3l-1 1.4H9l-1.7 6H3l1.7-6H2z',
  tasks: 'M9 2h6v2h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3zm1 2v1h4V4zm-.6 13.4 6.9-6.9-1.4-1.4-5.5 5.5-2.1-2.1-1.4 1.4z',
  shop: 'M5.5 8h13l1.2 13H4.3zM9 8V6.5a3 3 0 0 1 6 0V8h-2V6.5a1 1 0 0 0-2 0V8z',
  pass: 'M3 6h18v4.2a1.9 1.9 0 0 0 0 3.6V18H3v-4.2a1.9 1.9 0 0 0 0-3.6zm9 2.4-1.2 2.4-2.6.4 1.9 1.8-.5 2.6 2.4-1.2 2.4 1.2-.5-2.6 1.9-1.8-2.6-.4z',
  settings: 'M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.3 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z',
  close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  range: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  gift: 'M4 11h16v10H4zm-1-4h18v3H3zm8 0h2v14h-2zM8.5 7a2.5 2.5 0 1 1 3.5-2.3V7zm7 0H12V4.7A2.5 2.5 0 1 1 15.5 7z',
  wrap: 'M6 3h13v11.5H8.6A3.6 3.6 0 0 0 5 18.1V4a1 1 0 0 1 1-1zm2.6 13.5H21V21H8.6a2.25 2.25 0 1 1 0-4.5z',
  check: 'M9.2 16.6 4.9 12.3l-1.8 1.8 6.1 6.1L21 8.4l-1.8-1.8z',
  // (the Daily Shop's: Finishers a burst, Charms sparkles, Login Rewards a calendar, the clock a stopwatch)
  fin: 'M12.0 0.8L13.4 6.6L17.6 2.3L16.0 8.0L21.7 6.4L17.4 10.6L23.2 12.0L17.4 13.4L21.7 17.6L16.0 16.0L17.6 21.7L13.4 17.4L12.0 23.2L10.6 17.4L6.4 21.7L8.0 16.0L2.3 17.6L6.6 13.4L0.8 12.0L6.6 10.6L2.3 6.4L8.0 8.0L6.4 2.3L10.6 6.6z',
  charm: 'M10 2l2.2 6.8L19 11l-6.8 2.2L10 20l-2.2-6.8L1 11l6.8-2.2zm9 12 1 3 3 1-3 1-1 3-1-3-3-1 3-1z',
  cal: 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 9v11h14V9zm2 3h4v4H7z',
  watch: 'M9 1h6v2H9zm9.4 4.2 1.4-1.4 1.4 1.4-1.4 1.4zM12 4a9 9 0 1 1 0 18 9 9 0 1 1 0-18zm0 2a7 7 0 1 0 0 14 7 7 0 1 0 0-14zm-1 2h2v6h-2z',
  wallet: 'M4 5h14a2 2 0 0 1 2 2v1h-6a3 3 0 0 0 0 6h6v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm10 4.5h8v3h-8a1.5 1.5 0 0 1 0-3z'
};
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const svgI = (k, cls) => `<svg class="${cls || 'i'}" viewBox="0 0 24 24"><path d="${MB_ICONS[k]}"/></svg>`;
/* cube packs and the Premium Pass: real money (their ask: dollars where Rivals has Robux). Shown
   from these until the server says its own prices (server.js PRODUCTS: keep both the same). Cubes
   cost what Rivals' keys do in their video (their ask, 2026-12-09): 10 for $0.59 up to 1,100 for $37.49 */
const STORE_DEFAULT = { on: false, credit: false, items: [
  { id: 'cubes10', cubes: 10, usd: 0.59 }, { id: 'cubes40', cubes: 40, usd: 1.99, tag: '+19%' },
  { id: 'cubes450', cubes: 450, usd: 16.49, tag: '+61%' }, { id: 'cubes1100', cubes: 1100, usd: 37.49, tag: 'Best value' },
  { id: 'pass', pass: true, usd: 4.99 }] };
/* (their ask, 2026-12-10) the Shop: Home (was Featured) sells the boxes, capsule and packs; no Wraps
   or Boxes tab: wraps are only in the Daily Shop and the Wrap Boxes. The Backpack has no tabs: only
   what you haven't opened yet (Rivals' way) */
const SCREENS = {
  shop: { title: 'Shop', tabs: [['home', 'Home'], ['daily', 'Daily'], ['paints', 'Name Colors'], ['cubes', 'Cubes']] },
  pass: { title: 'Pass' },
  backpack: { title: 'Backpack' },
  tasks: { title: 'Tasks' }
};
const BOX_RC = '#c3c3c3';           // every box's card the same colour (their ask, 2026-12-10: none looks rarer than another)
const money = usd => '$' + usd.toFixed(2);
const cents = c => (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(2);       // (Credit: kept in cents)

const Menus = {
  screen: null, tab: null, confirmFn: null,

  init() {
    const bar = $('mbar');
    const btns = [['backpack', 'Backpack'], ['weapons', 'Weapons'], ['tasks', 'Tasks'], ['shop', 'Shop'], ['pass', 'Pass'], ['settings', 'Settings']];
    // PLAY opens the modes screen (playmenu.js: their ask, 2026-12-10, Rivals' layout)
    // (beside PLAY: your party's pictures and its +, party.js)
    bar.innerHTML = `<div class="mb-top"><button class="mb-play" id="mb-play">${svgI('play')}PLAY</button>${Party.barHtml()}</div>`
      + `<div class="mb-row">${btns.map(([k, n], i) => `<button class="mb" data-m="${k}" style="--i:${i}">${svgI(k)}<span>${n}</span><i class="dot hidden"></i></button>`).join('')}</div>`;
    $('mb-play').onclick = () => { if (this.search) this.stopSearch(); else PlayMenu.open(); };
    $('mb-search').onclick = e => { if (e.target.closest('.x')) this.stopSearch(); };
    bar.querySelectorAll('.mb').forEach(b => b.onclick = () => {
      Sfx.play('click', 0.6);
      if (b.dataset.m === 'settings') UI.toggleMenu(true); else this.open(b.dataset.m);
    });
    this.dots = Object.fromEntries([...bar.querySelectorAll('.mb')].map(b => [b.dataset.m, b.querySelector('.dot')]));
    const ms = $('mscreen');
    ms.innerHTML = '<div class="ms-bg" data-act="close"></div><div class="ms-box"><div class="ms-top"><div class="ms-title"></div><div class="ms-tabs"></div>'
      + `<div class="ms-cubes">${CUBE_ICON}<span></span></div><button class="ms-credit hidden" data-act="credit-add" title="Your Credit: click to add some">${svgI('wallet')}<span></span><i>+</i></button>`
      + `<button class="ms-x" data-act="close" title="Close (Esc)">${svgI('close')}</button></div>`
      + '<div class="ms-body"></div></div><div class="mc hidden"><div class="mc-box"><div class="mc-t"></div><div class="mc-s"></div><div class="mc-b"></div></div></div>';
    ms.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (b && ms.contains(b)) this.act(b.dataset.act, b.dataset, b);
    });
    $('loginpop').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act, b.dataset, b); });
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || Chat.isTyping()) return;
      if (G.uiOpen === 'screen') { if (!$('mscreen').querySelector('.mc').classList.contains('hidden')) this.confirmClose(); else this.close(); }
      else if (G.uiOpen === 'loginpop') this.closeLogin();
      else if (G.uiOpen === 'ubres') Unbox.closeResults();
    });
  },

  // ------------------------------------------------------------ bar
  /** every frame: the bar shows in the lobby when nothing is open; its dots count what you can claim */
  update(dt) {
    this.updateSearch(dt);
    if (this.screen === 'shop' && this.tab === 'daily') this.dailyTick();
    // (not on a queue pad either: its VS bar has the bottom of the screen)
    const show = G.state === 'lobby' && !G.uiOpen && $('vsbar').classList.contains('hidden');
    if (show !== this.barOn) {
      this.barOn = show;
      $('mbar').classList.toggle('hidden', !show);
      document.body.classList.toggle('mbar-on', show);      // (a key prompt goes up over it: index.html #prompt)
    }
    if (!show || (this.dotT = (this.dotT || 0) - dt) > 0) return;
    this.dotT = 0.5;
    const claimPass = Array.from({ length: PASS_TIERS }, (_, i) => [0, 1].filter(t => Progress.passState(i, t) === 'ready').length).reduce((a, b) => a + b, 0);
    const claimCon = Progress.conReady();
    this.setDot('pass', claimPass); this.setDot('tasks', claimCon); this.setDot('weapons', claimCon + Progress.newCount()); this.setDot('shop', Progress.loginReady() ? 1 : 0);
    this.setDot('backpack', BAG_IDS.reduce((n, id) => n + Progress.boxCount(id), 0));
  },
  setDot(k, n) { const d = this.dots[k]; if (!d) return; d.classList.toggle('hidden', !n); const t = n > 9 ? '9+' : String(n); if (d.textContent !== t) d.textContent = t; },
  // ------------------------------------------------------------ PLAY: the online queue
  /* (their ask, 2026-12-08: PLAY is the online queue, not a walk to the lobby's pads) Online the
     server queues you with everyone searching for that mode on the whole game server (server.js
     'mm': whichever of its servers they're in). Offline there's nobody else to find: after a short
     search the places are filled with bots, as the pads' matchmaking does. The pads stay for
     playing with the people in your own server. */
  search: null,          // { st, t: seconds, n: searching, need, net }
  play(id) {
    Sfx.play('click', 0.7);
    if (G.state !== 'lobby' || G.uiOpen) return;
    if (id === 'range') { this.stopSearch(true); Range.enter(); return; }
    if (id === 'ffa') { this.stopSearch(true); FFA.join(); return; }        // (a server of its own: ffa.js)
    const st = QUEUE_STATIONS.find(s => s.id === id);
    if (!st || Lobby.myPad) return;
    // (a party: only its leader searches, for all of it; not more of you than a side holds: party.js)
    if (Party.st && !Party.isLead()) { UI.toast('Only your party\'s leader can search.'); return; }
    if (Party.st && Party.st.m.length > Math.max(...st.teams)) { UI.toast(`Your party is too big for ${st.label}.`); return; }
    this.search = { st, t: 0, n: 1, need: st.teams.reduce((a, b) => a + b, 0), net: Net.online, wait: rand(3, 6) };
    if (Net.online) Net.send({ t: 'mm', st: st.id });
    this.renderSearch();
  },
  stopSearch(quiet) {
    if (!this.search) return;
    if (this.search.net && Net.online) Net.send({ t: 'mm', st: null });
    this.search = null;
    this.renderSearch();
    if (!quiet) Sfx.play('click', 0.5);
  },
  /** the server about your search: how many are searching for it, or it's over (st null: stopped,
      or a match was found, and its 'mstart' follows) */
  onSearch(m) {
    // (your party's leader started a search: yours too)
    if (!this.search && m.st && Party.st && !Party.isLead() && stationOf(m.st)) {
      const st = stationOf(m.st);
      this.search = { st, t: 0, n: Math.max(1, m.n | 0), need: m.need | 0 || st.teams.reduce((a, b) => a + b, 0), net: true, wait: 0, party: true };
      this.renderSearch();
      return;
    }
    const s = this.search;
    if (!s) return;
    if (!m.st) { if (s.net) { this.search = null; this.renderSearch(); } return; }
    if (m.st === s.st.id) { s.n = Math.max(1, m.n | 0); s.need = m.need | 0 || s.need; this.renderSearch(); }
  },
  updateSearch(dt) {
    const s = this.search;
    if (!s) return;
    // (into the range, onto a pad, or into a match some other way: not searching any more)
    if (G.state !== 'lobby' || Lobby.myPad || Match.vote) { this.stopSearch(true); return; }
    const sec = Math.floor(s.t);
    s.t += dt;
    if (Math.floor(s.t) !== sec) this.renderSearch();
    if (!s.net && s.t >= s.wait) {
      this.search = null; this.renderSearch();
      this.clearUi();
      Lobby.launchBots(s.st);
    }
  },
  renderSearch() {
    const s = this.search, el = $('mb-search'), btn = $('mb-play');
    el.classList.toggle('hidden', !s);
    btn.classList.toggle('searching', !!s);
    btn.innerHTML = s ? '<span class="sp"></span>SEARCHING' : svgI('play') + 'PLAY';
    if (!s) return;
    const t = Math.floor(s.t), clock = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    el.innerHTML = `<span class="sp"></span><div><b>Searching for players…</b><span>${escapeHtml(s.st.label)} · ${clock}`
      + `${s.net ? ` · ${Math.min(s.n, s.need)}/${s.need} searching` : ''}</span></div><button class="x" title="Stop searching">${svgI('close')}</button>`;
  },
  /** a match was found: whatever was open in the lobby closes */
  /** the lobby's own menus close: a match is starting, or you stepped on a queue pad (their ask,
      2026-12-09: "close any menu that can only open in the lobby if player joined queue pad or in a
      match"). onPad: what opens anywhere (the Esc menu, a player's card) stays */
  clearUi(onPad) {
    if (G.uiOpen === 'screen') this.close();
    else if (G.uiOpen === 'loginpop') this.closeLogin();
    else if (G.uiOpen === 'ubres') Unbox.closeResults();
    else if (G.uiOpen === 'servers') UI.closeServers();
    else if (G.uiOpen === 'armory') Armory.close(true);
    else if (G.uiOpen === 'play') PlayMenu.close(true);
    else if (G.uiOpen === 'party') Party.close(true);
    else if (G.uiOpen === 'profile') Profile.close(true);
    else if (G.uiOpen === 'menu' && !onPad) UI.toggleMenu(false);
    else if ((G.uiOpen === 'gmenu' || GameMenu.on) && !onPad) GameMenu.close(true);
    Social.closePop();                                 // (View Avatar, Send Gift)
    if (!onPad) Social.closeCard();                    // (a player's card doesn't come into the match either)
  },
  /** on a queue pad the lobby's menus stay shut (they closed as you stepped on it): true = not now */
  onPad() {
    if (G.state !== 'lobby' || !Lobby.myPad) return false;
    UI.toast('Step off the queue pad first.');
    return true;
  },

  // ------------------------------------------------------------ the screen
  open(which, tab) {
    if (this.onPad()) return;
    if (which === 'weapons') { this.shut(); Armory.open(tab); return; }
    if (G.state !== 'lobby' || (G.uiOpen && G.uiOpen !== 'screen')) return;
    const S = SCREENS[which];
    if (!S) return;
    const ms = $('mscreen');
    clearTimeout(ms._t);
    this.screen = which;
    this.tab = S.tabs ? (S.tabs.some(t => t[0] === tab) ? tab : S.tabs[0][0]) : null;
    G.uiOpen = 'screen';
    Input.unlock();
    ms.querySelector('.ms-title').textContent = S.title;
    ms.classList.remove('hidden', 'out');
    ms.classList.remove('in'); void ms.offsetWidth; ms.classList.add('in');
    this.render(true);
    if (which === 'shop' || which === 'pass') Account.fetchStore();
  },
  close() {
    if (G.uiOpen !== 'screen') return;
    const ms = $('mscreen');
    this.confirmClose(true);
    ms.classList.add('out');
    clearTimeout(ms._t);
    ms._t = setTimeout(() => { ms.classList.add('hidden'); ms.classList.remove('out', 'in'); }, 170);
    G.uiOpen = null;
    this.screen = null;
    Sfx.play('click', 0.5);
  },
  /** gone at once, no sound (another screen takes over) */
  shut() {
    const ms = $('mscreen');
    this.confirmClose(true);
    clearTimeout(ms._t);
    ms.classList.add('hidden'); ms.classList.remove('out', 'in');
    if (G.uiOpen === 'screen') G.uiOpen = null;
    this.screen = null;
  },
  /** draw the open screen (fresh: its cards pop in one after another) */
  render(fresh) {
    if (!this.screen) return;
    const ms = $('mscreen'), S = SCREENS[this.screen], body = ms.querySelector('.ms-body');
    ms.querySelector('.ms-tabs').innerHTML = S.tabs ? S.tabs.map(([k, n]) => `<button class="mt${k === this.tab ? ' on' : ''}" data-act="tab" data-tab="${k}">${n}</button>`).join('') : '';
    ms.querySelector('.ms-cubes span').textContent = Progress.cubes().toLocaleString();
    // (your Credit, in the Shop and the Pass: Roblox's balance, where it's spent)
    const cr = ms.querySelector('.ms-credit'), showCr = (this.screen === 'shop' || this.screen === 'pass') && Account.creditOk();
    cr.classList.toggle('hidden', !showCr);
    if (showCr) cr.querySelector('span').textContent = Account.creditText();
    const top = body.scrollTop;
    if (this.lz) this.lz.q.length = 0;           // (only what this draw still shows)
    body.innerHTML = this['draw_' + this.screen](this.tab);
    this.runLazy();
    body.classList.toggle('fresh', !!fresh);
    if (fresh) { body.scrollTop = 0; void body.offsetWidth; } else body.scrollTop = top;
    body.querySelectorAll('.pop').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
    if (this.screen === 'pass' && fresh) {
      const cur = body.querySelector('.pt.cur');
      if (cur) body.querySelector('.p-strip').scrollLeft = Math.max(0, cur.offsetLeft - 160);
    }
  },
  act(a, d, el) {
    switch (a) {
      case 'close': this.close(); return;
      case 'tab': if (d.tab !== this.tab) { this.tab = d.tab; Sfx.play('click', 0.5); this.render(true); } return;
      case 'goto': { const m = d.m, t = d.tab; this.confirmClose(true); this.screen = null; G.uiOpen = null; this.open(m, t); return; }
      case 'buy-wrap': { const w = WRAP_BY_ID[d.id]; this.confirm(`Buy the ${w.name} wrap?`, `It's for the ${WEAPON_DEFS[w.w].name}: put it on in the Weapons menu.`, w.price, () => Progress.buyWrap(d.id)); return; }
      case 'dly-refresh': this.confirm('Refresh the Daily Shop?', 'Every featured wrap, finisher, wrap and charm in it changes now (they would at midnight anyway).', DAILY_REFRESH, () => { if (Progress.refreshDaily()) { Sfx.play('equip', 0.6); this.render(true); } return false; }); return;
      case 'buy-paint': { const p = PAINT_BY_ID[d.id]; this.confirm('Buy ' + p.name + '?', 'Your name in the lobby and the chat, in this colour.', p.price, () => Progress.buyPaint(d.id)); return; }
      case 'buy-real': Account.buy(d.id); return;
      case 'spend': {            // Buy, in the Credit box: yours at once (not done: the box again, as it is now)
        if (el) el.disabled = true;
        Account.spend(d.id).then(ok => { if (!this.screen) return; if (ok) { this.confirmClose(); this.render(); } else this.creditBuy(d.id, true); });
        return;
      }
      case 'card-buy': this.confirmClose(); Account.card(d.id); return;
      case 'credit-add': this.creditAdd(); return;
      case 'credit-pay': this.confirmClose(); Account.addCredit(+d.n); return;
      case 'claim-login': if (Progress.claimLogin()) { Sfx.play('roundWin', 0.6); this.render(); this.renderLogin(); } return;
      case 'claim-pass': if (Progress.claimPass(+d.i, +d.t)) { this.flash(el); setTimeout(() => this.render(), 120); } return;
      case 'claim-all': if (Progress.claimAllPass()) this.render(); return;
      case 'claim-con': if (Progress.conClaim(d.w, d.tr)) this.render(); return;
      case 'con-sort': if (d.id !== this.conSort) { this.conSort = d.id; Sfx.play('click', 0.5); this.render(); } return;
      case 'set-paint': Progress.setPaint(d.id || null); Sfx.play('equip', 0.6); this.render(); return;
      case 'buy-item': {
        const it = Charms.info(d.cat, d.id);
        if (!it) return;
        this.confirm(`Buy the ${it.name} ${d.cat === 'charm' ? 'charm' : 'finisher'}?`, `It's for the ${WEAPON_DEFS[it.w].name}: put it on in the Weapons menu.`, it.price, () => Progress.buyItem(d.cat, d.id));
        return;
      }
      case 'buy-box': { const b = BOXES[d.id]; if (b) this.confirm(`Buy a ${b.name}?`, 'It goes in your Backpack: open it there.', b.price, () => Progress.buyBox(d.id)); return; }
      case 'box-view': this.boxView(d.id); return;
      case 'box-use': this.boxUse(d.id); return;
      case 'bv-row': el.classList.toggle('open'); Sfx.play('click', 0.35); return;
      case 'open-box': {             // opened in the lobby, in front of you: the menu goes
        if (!Progress.boxCount(d.id)) return;
        this.confirmClose(true);
        this.close();
        Progress.openBoxes(d.id, +d.n || 1);
        return;
      }
      case 'yes': { const f = this.confirmFn; this.confirmClose(); if (f && f()) this.render(); return; }
      case 'no': this.confirmClose(); return;
      case 'login-close': this.closeLogin(); return;
    }
  },
  /** a press flash on something that isn't a .btn */
  flash(el) { if (el) el.animate([{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 350, easing: 'cubic-bezier(0.61, 1, 0.88, 1)' }); },

  /** "Buy X for n cubes?" (short of cubes: how many more, and the way to the Cubes tab) */
  confirm(title, sub, price, fn) {
    const mc = $('mscreen').querySelector('.mc'), short = price - Progress.cubes();
    mc.classList.remove('wide');
    mc.querySelector('.mc-t').textContent = title;
    mc.querySelector('.mc-s').innerHTML = short > 0 ? `You need <b>${short}</b> more ${short === 1 ? 'cube' : 'cubes'}.` : escapeHtml(sub);
    mc.querySelector('.mc-b').innerHTML = short > 0
      ? '<button class="btn dark" data-act="no">Not now</button><button class="btn cy" data-act="goto" data-m="shop" data-tab="cubes">Get cubes</button>'
      : `<button class="btn dark" data-act="no">Cancel</button><button class="btn" data-act="yes">${CUBE_ICON}<b>${price}</b></button>`;
    this.confirmFn = short > 0 ? null : fn;
    mc.classList.remove('hidden', 'out'); void mc.offsetWidth;
    Sfx.play('click', 0.6);
  },
  /** Roblox's purchase box, paid with your Credit (their ask, 2026-12-09): what it is and its price,
      your Credit now and after, Buy now (yours at once: Account.spend). Short of Credit: how much
      more, Add Credit, or pay for this one thing by card on Stripe's page. again: shown again after
      a try that didn't go through (no sound) */
  creditBuy(id, again) {
    const it = this.storeItem(id), mc = $('mscreen').querySelector('.mc');
    if (!it || !this.screen) return;
    mc.classList.remove('wide');
    if (it.pass && Settings.data.pass.prem) { this.confirmClose(true); this.render(); return; }
    const inf = Account.creditInf(), have = Account.credit(), c = Math.round(it.usd * 100), short = inf ? 0 : c - have, on = !!(Account.store && Account.store.on);
    mc.querySelector('.mc-t').textContent = 'Buy ' + (it.pass ? 'the Premium Pass' : it.cubes.toLocaleString() + ' Cubes') + '?';
    mc.querySelector('.mc-s').innerHTML = `<div class="mc-it">${it.pass ? '<span class="mc-pass">PREMIUM PASS</span>' : CUBE_ICON + '<b>' + it.cubes.toLocaleString() + '</b>'}<span class="mc-usd">${money(it.usd)}</span></div>`
      + `<div class="mc-cr">${svgI('wallet')}Your Credit: <b>${Account.creditText()}</b>${inf ? ' · free for the Owner' : short > 0 ? ` · <span class="mc-short">you need ${cents(short)} more</span>` : ` · after: <b>${cents(have - c)}</b>`}</div>`;
    mc.querySelector('.mc-b').innerHTML = short > 0
      ? '<button class="btn dark" data-act="no">Not now</button>' + (on ? `<button class="btn usd" data-act="card-buy" data-id="${id}">Pay by card</button><button class="btn" data-act="credit-add">Add Credit</button>` : '')
      : `<button class="btn dark" data-act="no">Cancel</button><button class="btn" data-act="spend" data-id="${id}">Buy for ${money(it.usd)}</button>`;
    this.showBox(mc, !again);
  },
  /** Add Credit: the amounts, each one to Stripe's page (an account holds at most store.max) */
  creditAdd() {
    const s = Account.store || {}, mc = $('mscreen').querySelector('.mc'), have = Account.credit(), max = s.max || 20000;
    if (!Account.creditOk() || !this.screen) return;
    mc.classList.remove('wide');
    mc.querySelector('.mc-t').textContent = Account.creditInf() ? 'Your Credit' : 'Add Credit';
    // (the Owner's has no end: nothing to add)
    if (Account.creditInf()) {
      mc.querySelector('.mc-s').innerHTML = `<div class="mc-cr">${svgI('wallet')}Your Credit: <b>∞</b></div><div class="mc-fine">As the Owner, your Credit has no end: everything in the Shop is yours for nothing. Send some to a player with Send Gift on their card.</div>`;
      mc.querySelector('.mc-b').innerHTML = '<button class="btn dark" data-act="no">Close</button>';
      this.showBox(mc, true);
      return;
    }
    mc.querySelector('.mc-s').innerHTML = `<div class="mc-cr">${svgI('wallet')}Your Credit: <b>${cents(have)}</b></div>`
      + '<div class="mc-fine">Credit is money kept on your account: cube packs and the Premium Pass are yours in one click. It stays in Web Rivals: it can\'t be cashed out or moved to another account.</div>';
    mc.querySelector('.mc-b').innerHTML = (s.on ? `<div class="mc-amts">${(s.add || []).map(n => `<button class="btn usd" data-act="credit-pay" data-n="${n}"`
      + `${have + n > max ? ` disabled title="An account holds at most ${cents(max)}"` : ''}>+${cents(n)}</button>`).join('')}</div>` : '<div class="mc-fine">Adding Credit isn\'t switched on for this server yet.</div>')
      + '<button class="btn dark" data-act="no">Cancel</button>';
    this.showBox(mc, true);
  },
  /** the box over the screen, in (with a pop, if it wasn't up) */
  showBox(mc, sound) {
    this.confirmFn = null;
    if (mc.classList.contains('hidden') || mc.classList.contains('out')) { mc.classList.remove('hidden', 'out'); void mc.offsetWidth; }
    if (sound) Sfx.play('click', 0.6);
  },
  confirmClose(quiet) {
    const mc = $('mscreen').querySelector('.mc');
    this.confirmFn = null;
    if (mc.classList.contains('hidden')) return;
    if (quiet) { mc.classList.add('hidden'); return; }
    mc.classList.add('out');
    setTimeout(() => mc.classList.add('hidden'), 150);
  },

  // ------------------------------------------------------------ pieces
  price(act, id, n, more) {
    const short = Progress.cubes() < n;
    return `<button class="pbtn${short ? ' short' : ''}" data-act="${act}" data-id="${id}"${more || ''}>${CUBE_ICON}<b>${n}</b></button>`;
  },
  rar(r) { return `<span class="rar" style="--rc:${RARITIES[r].color}">${RARITIES[r].name}</span>`; },
  /** a reward's picture + words: { c } cubes, { w } a wrap, { n } a name colour */
  reward(r) {
    if (r.c) return `<div class="rw-ic">${CUBE_ICON}</div><div class="rw-n">×${r.c}</div>`;
    if (r.w) { const w = WRAP_BY_ID[r.w]; return `<div class="rw-ic"><img class="rl" src="${Wraps.roll(w)}" alt=""></div><div class="rw-n" style="color:${RARITIES[w.r].color}">${escapeHtml(w.name)}</div><div class="rw-w">${WEAPON_DEFS[w.w].name}</div>`; }
    if (r.n) return `<div class="rw-ic"><span class="pn" style="color:${PAINT_BY_ID[r.n].color}">Aa</span></div><div class="rw-n" style="color:${PAINT_BY_ID[r.n].color}">${escapeHtml(PAINT_BY_ID[r.n].name)}</div>`;
    if (r.b && BOXES[r.b]) return `<div class="rw-ic"><img class="rl" src="${Unbox.icon(r.b)}" alt=""></div><div class="rw-n">${escapeHtml(BOXES[r.b].name)}</div>`;
    // (that look for a random weapon of yours, or for every weapon)
    const k = r.rw ? ['wrap', r.rw] : r.rc ? ['charm', r.rc] : r.rf ? ['fin', r.rf] : r.aw ? ['wrap', r.aw, 1] : r.ac ? ['charm', r.ac, 1] : r.af ? ['fin', r.af, 1] : null;
    if (k) {
      const [cat, look, all] = k, L = Progress.lookInfo(cat, look), kind = cat === 'wrap' ? 'wrap' : cat === 'charm' ? 'charm' : 'finisher';
      return `<div class="rw-ic" title="The ${escapeHtml(L.name)} ${kind} for ${all ? 'every weapon, the locked ones too' : 'a random weapon you own'}"><img class="rl" src="${this.lookPic(cat, look)}" alt=""></div>`
        + `<div class="rw-n" style="color:${RARITIES[L.r].color}">${escapeHtml(L.name)}</div><div class="rw-w${all ? ' all' : ''}">${all ? 'ALL WEAPONS' : 'Random weapon'}</div>`;
    }
    return '';
  },
  /** a look's picture: a wrap's rolled sheet, a charm, a finisher */
  lookPic(cat, look) {
    if (cat === 'wrap') { const w = WRAP_BY_ID['ak_' + look]; return w ? Wraps.roll(w) : ''; }
    return cat === 'charm' ? Charms.icon(look) : Charms.finSrc(look);
  },
  /** a charm's or a finisher's card in the Daily Shop (the wrap card's look): its picture on its
      rarity's colour, its weapon in the corner, the name; the price, or a check (yours) */
  itemCard(cat, it) {
    const own = Progress.hasItem(cat, it.id), kind = cat === 'charm' ? 'Charm' : 'Finisher';
    const foot = own ? `<span class="wc-ck">${svgI('check')}</span>` : this.price('buy-item', it.id, it.price, ` data-cat="${cat}"`);
    return `<div class="wcard pop" style="--rc:${RARITIES[it.r].color}" title="${escapeHtml(it.name)} · ${kind} · ${WEAPON_DEFS[it.w].name} · ${RARITIES[it.r].name}">`
      + `<img class="wc-pic${cat === 'fin' ? ' fin' : ''}" ${cat === 'fin' ? `src="${Charms.pic(cat, it.id)}"` : this.lazy('c:' + it.look, () => Charms.pic(cat, it.id))} alt=""><div class="wc-wpn"><img src="${UI.icons[it.w]}" alt=""></div>`
      + `<div class="wc-n">${escapeHtml(it.name)}</div>${foot}</div>`;
  },
  /** a box's card: its picture, what's in it, View (its contents) and its price, or Open (yours: how
      many at once). Every box in the same colour (BOX_RC) */
  boxCard(id, mode) {
    const b = BOXES[id], n = Progress.boxCount(id);
    const what = { wrap: 'A wrap', charm: 'A charm', fin: 'A finisher' }[b.kind] + (b.w ? ' for the ' + WEAPON_DEFS[b.w].name : ' for a weapon');
    const btns = `<button class="btn dark sm" data-act="box-view" data-id="${id}">View</button>`
      + (mode === 'mine' ? `<button class="btn sm" data-act="box-use" data-id="${id}">Open</button>` : this.price('buy-box', id, b.price));
    // (a weapon's own capsule, from its contract: the weapon on its top right, the count on its left)
    return `<div class="card it bx pop" style="--rc:${BOX_RC}"><div class="it-pic"><img src="${Unbox.icon(id)}" alt="">${b.w ? `<div class="wc-wpn"><img src="${UI.icons[b.w]}" alt=""></div>` : ''}${n ? `<span class="bx-n${b.w ? ' l' : ''}">×${n}</span>` : ''}</div>`
      + `<div class="it-n">${escapeHtml(b.name)}</div><div class="bx-s">${what}</div><div class="it-b">${btns}</div></div>`;
  },
  /** Open: how many at once (their ask, 2026-12-10: many at a time, as Rivals) */
  boxUse(id) {
    const b = BOXES[id], n = Progress.boxCount(id), mc = $('mscreen').querySelector('.mc');
    if (!b || !n) return;
    const amts = [1, 5, 10, 25].filter(k => k < n).concat([n]);
    mc.classList.remove('wide');
    mc.querySelector('.mc-t').textContent = 'Open ' + b.name;
    mc.querySelector('.mc-s').innerHTML = `<div class="mc-it"><img class="bxi" src="${Unbox.icon(id)}" alt=""></div>You have <b>${n}</b>. How many?`;
    mc.querySelector('.mc-b').innerHTML = amts.map(k => `<button class="btn" data-act="open-box" data-id="${id}" data-n="${k}">${k === n && n > 1 ? 'All ' : ''}×${k}</button>`).join('')
      + '<button class="btn dark" data-act="no">Cancel</button>';
    this.showBox(mc, true);
  },
  /** what's in a box (View; their ask, 2026-12-10, set out as Rivals' "Your Odds"): the box, then a row
      for everything it can give, best first: its picture on its rarity's colour, its name in that
      colour, what it is, and its chance in one box (by the odds of its rarity, then one of that rarity:
      Charms.roll). A row opens to the weapons it can come for */
  boxView(id) {
    const b = BOXES[id], mc = $('mscreen').querySelector('.mc'), n = Progress.boxCount(id);
    if (!b) return;
    const byLook = new Map(), all = Charms.pool(id);
    for (const x of all) {
      const it = Charms.info(x.cat, x.id);
      if (!byLook.has(it.look)) byLook.set(it.look, { cat: x.cat, look: it.look, name: it.name, r: it.r, ws: [] });
      byLook.get(it.look).ws.push(it.w);
    }
    const looks = [...byLook.values()].sort((p, q) => q.r - p.r || p.name.localeCompare(q.name));
    const tot = b.odds.reduce((t, o, r) => t + (looks.some(x => x.r === r) ? o : 0), 0) || 1;
    const chance = x => b.odds[x.r] / tot * x.ws.length / all.filter(y => y.r === x.r).length * 100;
    const pct = v => (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + '%';
    const kind = { wrap: 'wrap', charm: 'charm', fin: 'finisher' }[b.kind];
    mc.querySelector('.mc-t').textContent = 'Your Odds';
    mc.querySelector('.mc-s').innerHTML = `<div class="bv-box"><img src="${Unbox.icon(id)}" alt=""><b>${escapeHtml(b.name)}</b><span>One ${kind} for a random weapon</span></div>`
      + `<div class="bv-list">${looks.map(x => `<div class="bv-row" data-act="bv-row" style="--rc:${RARITIES[x.r].color}"><i class="bv-tri"></i>`
        + `<span class="bv-pic"><img src="${this.lookPic(x.cat, x.look)}" alt=""></span><span class="bv-n"><b>${escapeHtml(x.name)}</b><small>${RARITIES[x.r].name} ${kind} for a random weapon</small></span>`
        + `<em>${pct(chance(x))}</em></div><div class="bv-ws">${x.ws.map(w => `<span title="${escapeHtml(WEAPON_DEFS[w].name)}"><img src="${UI.icons[w]}" alt=""></span>`).join('')}</div>`).join('')}</div>`
      + `<div class="mc-fine">For a weapon you own first, then for the others: never one you already have. Have them all and you get your cubes back.</div>`;
    mc.querySelector('.mc-b').innerHTML = '<button class="btn dark" data-act="no">Close</button>'
      + (n ? `<button class="btn" data-act="box-use" data-id="${id}">Open (${n} left)</button>` : `<button class="btn" data-act="buy-box" data-id="${id}">Buy ${CUBE_ICON}<b>${b.price}</b></button>`);
    mc.classList.add('wide');
    this.showBox(mc, true);
  },
  /** a wrap's card in the Daily Shop (their reference): the rolled sheet on its rarity's colour, its
      weapon in the corner, the name; under it the price, or a check (yours) */
  wrapCard(w) {
    const own = Progress.hasWrap(w.id);
    const foot = own ? `<span class="wc-ck">${svgI('check')}</span>` : this.price('buy-wrap', w.id, w.price);
    return `<div class="wcard pop" style="--rc:${RARITIES[w.r].color}" title="${escapeHtml(w.name)} · ${WEAPON_DEFS[w.w].name} · ${RARITIES[w.r].name}">`
      + `<img class="wc-roll" ${this.lazy('r:' + w.look, () => Wraps.roll(w))} alt=""><div class="wc-wpn"><img src="${UI.icons[w.w]}" alt=""></div>`
      + `<div class="wc-n">${escapeHtml(w.name)}</div>${foot}</div>`;
  },
  /** a picture that may not be drawn yet (the Daily Shop's 40-odd took 1.5 s cold, the tab frozen
      till they were): drawn already, its src; else a blank one, drawn after the tab shows, one a
      frame from the top (runLazy) -> the img's src attribute */
  lazy(key, fn) {
    const L = this.lz || (this.lz = { done: new Map(), q: [] });
    if (L.done.has(key)) return `src="${L.done.get(key)}"`;
    if (!L.q.some(j => j.key === key)) L.q.push({ key, fn });
    return `src="${BLANK_IMG}" data-lz="${key}"`;
  },
  runLazy() {
    const L = this.lz;
    if (!L || L.run || !L.q.length) return;
    L.run = true;
    const step = () => {
      const t = performance.now();
      while (L.q.length && performance.now() - t < 12) {
        const j = L.q.shift();
        let src = BLANK_IMG;
        try { src = j.fn() || BLANK_IMG; } catch (e) { console.warn('picture', j.key, e); }
        L.done.set(j.key, src);
        document.querySelectorAll(`#mscreen img[data-lz="${j.key}"]`).forEach(im => { im.src = src; im.removeAttribute('data-lz'); im.classList.add('lz-in'); });
      }
      if (L.q.length && this.screen) requestAnimationFrame(step); else L.run = false;
    };
    requestAnimationFrame(step);
  },
  /** a featured wrap (the Daily Shop's top row, where Rivals has its skins): its name over the weapon
      wearing it, drawn big and spilling out of the card, the price hanging off the bottom */
  featCard(w) {
    const own = Progress.hasWrap(w.id), wn = WEAPON_DEFS[w.w].name;
    const foot = own ? `<span class="wc-ck">${svgI('check')}</span>` : this.price('buy-wrap', w.id, w.price);
    return `<div class="dfc pop" style="--rc:${RARITIES[w.r].color}" title="${escapeHtml(w.name)} · ${wn} · ${RARITIES[w.r].name}">`
      + `<img class="dfc-pic" ${this.lazy('f:' + w.w + ':' + w.look, () => Progress.wrapIcon(w.w, w.look, 'feat'))} alt=""><div class="dfc-n">${escapeHtml(w.name)}</div><div class="dfc-s">${wn}</div>${foot}</div>`;
  },
  /** a name colour's card (the Shop: its Name Colors and Home's picks; their ask, 2026-12-10: the
      Backpack has none, so they go on here): the price, or Use / Take off (yours) */
  paintCard(p) {
    const own = Progress.hasPaint(p.id), on = Settings.data.paint === p.id, name = escapeHtml(Account.user ? Account.shownName() : G.player.name);
    const btn = !own ? this.price('buy-paint', p.id, p.price)
      : `<button class="btn ${on ? 'dark' : ''}" data-act="set-paint" data-id="${on ? '' : p.id}">${on ? 'Take off' : 'Use'}</button>`;
    return `<div class="card it pop${on ? ' sel' : ''}" style="--rc:${RARITIES[p.r].color}"><div class="it-pic pnm" style="color:${p.color}">${name}</div>`
      + `<div class="it-n">${escapeHtml(p.name)}</div>${this.rar(p.r)}<div class="it-b">${btn}</div></div>`;
  },
  /** Home's name colour picks: 2, new at midnight */
  picks() {
    const day = Tasks.today();
    let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
    const a = NAME_PAINTS.filter(p => p.shop !== false), out = [];
    while (out.length < 2 && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]);
    return out;
  },
  untilMidnight(secs) {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), t = Math.max(0, Math.floor((next - now) / 1000)), m = Math.floor(t / 60);
    return `${Math.floor(m / 60)}h ${m % 60}m` + (secs ? ` ${t % 60}s` : '');
  },
  /** the Daily Shop's clock, every second it's open; at midnight, the new shop */
  dailyTick() {
    if (this.dlyDay && this.dlyDay !== Tasks.today()) { this.render(); return; }
    const el = document.querySelector('#mscreen .dly-t'), t = this.untilMidnight(true);
    if (el && el.textContent !== t) el.textContent = t;
  },
  storeItem(id) { const s = Account.store || STORE_DEFAULT; return s.items.find(x => x.id === id) || STORE_DEFAULT.items.find(x => x.id === id); },
  /** a real-money button: the price, or why it can't be bought here */
  realBtn(id) {
    const it = this.storeItem(id);
    return `<button class="btn usd" data-act="buy-real" data-id="${id}">${money(it.usd)}</button>`;
  },
  storeNote() {
    const s = Account.store;
    if (s && s.on && Account.creditOk()) return '<div class="note">Bought at once with your Credit (top right: add some with a card on Stripe\'s page), or pay for one thing by card there.</div>';
    if (s && s.on) return '<div class="note">Payments are handled by Stripe: you go to their checkout page and come back here.</div>';
    return `<div class="note">${!Net.enabled ? 'Buying with real money only works when the game is played online.' : 'Real-money purchases aren\'t switched on for this server yet.'}</div>`;
  },

  // ------------------------------------------------------------ Shop
  draw_shop(tab) {
    if (tab === 'home') {
      const d = Settings.data;
      return `<div class="sec-h pop">Boxes<span class="sub">something random inside, for a weapon you own first: it goes in your Backpack</span></div>`
        + `<div class="grid g6">${BOX_IDS.map(id => this.boxCard(id, 'shop')).join('')}</div>`
        + `<div class="sec-h pop">Today's picks<span class="sub">new in ${this.untilMidnight()}</span></div>`
        + `<div class="row2"><div class="grid g2">${this.picks().map(p => this.paintCard(p)).join('')}</div>`
        + `<div class="card promo pop" data-act="goto" data-m="pass"><div class="pr-t">PREMIUM PASS</div><div class="pr-s">${d.pass.prem ? 'You have it: claim your rewards!' : '30 tiers of extra rewards, Pass-only wraps and name colours'}</div>`
        + `<div class="pr-b">${d.pass.prem ? '<span class="own">Owned</span>' : this.realBtn('pass')}</div></div></div>`;
    }
    if (tab === 'paints') return `<div class="sec-h pop">Name Colors<span class="sub">your name in the lobby and the chat: Use one of yours to wear it</span></div>`
      + `<div class="grid g4">${NAME_PAINTS.filter(p => p.shop !== false || Progress.hasPaint(p.id)).map(p => this.paintCard(p)).join('')}</div>`;
    if (tab === 'cubes') {
      const packs = (Account.store || STORE_DEFAULT).items.filter(x => x.cubes);
      return `<div class="sec-h pop">Cubes<span class="sub">for weapons, wraps, charms, finishers, boxes and name colours</span></div>`
        + `<div class="grid g4">${packs.map((p, i) => `<div class="card pack pop" style="--k:${i}">${p.tag ? `<span class="tagp">${p.tag}</span>` : ''}<div class="pk-c">${CUBE_ICON.repeat(Math.min(4, i + 1))}</div>`
          + `<div class="pk-n">${p.cubes.toLocaleString()}</div><div class="pk-s">cubes</div>${this.realBtn(p.id)}</div>`).join('')}</div>${this.storeNote()}`;
    }
    if (tab === 'daily') {
      // (their ask, from their Rivals video: finishers, wraps and charms, each for a weapon, new every
      // day, the login rewards under them; laid out as their Rivals screenshots, 2026-12-10: a bar
      // with "refresh shop now" and the time left, the featured wraps big, then each kind 7 across
      // under its own heading. A card's name shows when you point at it, as Rivals')
      const D = Progress.daily(), sec = (ic, h) => `<div class="dly-sec pop">${svgI(ic, 'dly-ic')}<span>${h}</span></div>`;
      const grid = cards => `<div class="dly-grid">${cards.join('')}</div>`;
      this.dlyDay = Tasks.today();
      return `<div class="dly"><div class="dly-bar pop">${this.price('dly-refresh', '', DAILY_REFRESH)}<span class="dly-rf">refresh shop now</span>`
        + `<span class="dly-in">shop will refresh in</span><b class="dly-t">${this.untilMidnight(true)}</b>${svgI('watch', 'dly-w')}</div>`
        + `<div class="dly-feat">${D.feat.map(w => this.featCard(w)).join('')}</div>`
        + sec('fin', 'Finishers') + grid(D.fins.map(x => this.itemCard('fin', x)))
        + sec('wrap', 'Wraps') + grid(D.wraps.map(x => this.wrapCard(x)))
        + sec('charm', 'Charms') + grid(D.charms.map(x => this.itemCard('charm', x)))
        + this.loginHtml(true) + '</div>';
    }
    return '';
  },
  /** the 7 login days (inShop: the Daily tab; else the popup) */
  loginHtml(inShop) {
    const n = Progress.loginDay(), ready = Progress.loginReady();
    if (inShop) return this.loginDays(n, ready);
    const day = i => {
      // claimed: the days before the next one; claimed today with the week just finished (n back to 0): all seven
      const got = ready ? i < n : n === 0 || i < n;
      const cls = got ? 'got' : i === n && ready ? 'today' : '';
      return `<div class="ld pop ${cls}${i === LOGIN_REWARDS.length - 1 ? ' big' : ''}"><div class="ld-d">Day ${i + 1}</div><div class="ld-c">${CUBE_ICON}</div><div class="ld-n">×${LOGIN_REWARDS[i]}</div>`
        + (got ? `<div class="ld-ok"><svg viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg></div>` : '') + (i === LOGIN_REWARDS.length - 1 ? '<div class="ld-gp">Grand prize!</div>' : '') + '</div>';
    };
    return `<div class="sec-h pop">Login Rewards<span class="sub">${ready ? 'today\'s reward is ready' : 'next one in ' + this.untilMidnight()}</span></div>`
      + `<div class="ldays">${LOGIN_REWARDS.map((_, i) => day(i)).join('')}</div>`
      + `<div class="ld-row">${ready ? `<button class="btn big" data-act="claim-login">Claim Day ${n + 1}</button>` : '<span class="muted">Come back tomorrow for the next one.</span>'}${inShop ? '' : '<button class="btn dark" data-act="login-close">Later</button>'}</div>`;
  },

  /** the Daily Shop's login rewards (their Rivals screenshots): Days 1-6 three across in two rows,
      Day 7 big beside them. Claimed: green under a big check; today's: click it to claim */
  loginDays(n, ready) {
    const last = LOGIN_REWARDS.length - 1;
    const day = i => {
      const got = ready ? i < n : n === 0 || i < n, today = !got && ready && i === n, next = !got && !ready && i === n;
      return `<div class="ld pop${got ? ' got' : today ? ' today' : ''}${i === last ? ' big' : ''}"${today ? ' data-act="claim-login"' : ''}>`
        + `<div class="ld-d">Day ${i + 1}</div><div class="ld-c">${CUBE_ICON.repeat(i === last ? 3 : 1)}</div><div class="ld-n">×${LOGIN_REWARDS[i]}</div>`
        + (i === last ? '<div class="ld-gp">Grand prize!</div>' : '')
        + (got ? `<div class="ld-ok"><svg viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg></div>` : '')
        + (today ? '<span class="ld-go">Claim</span>' : next ? '<span class="ld-go off">Tomorrow</span>' : '') + '</div>';
    };
    return `<div class="dly-sec pop">${svgI('cal', 'dly-ic')}<span>Login Rewards</span></div><div class="dly-days">${LOGIN_REWARDS.map((_, i) => day(i)).join('')}</div>`;
  },

  // ------------------------------------------------------------ Pass
  draw_pass() {
    const d = Settings.data, tier = Progress.passTier(), frac = Progress.passFrac(), ready = Array.from({ length: PASS_TIERS }, (_, i) => [0, 1].filter(t => Progress.passState(i, t) === 'ready').length).reduce((a, b) => a + b, 0);
    const cell = (i, t) => {
      const st = Progress.passState(i, t);
      const lab = st === 'ready' ? `<button class="btn sm" data-act="claim-pass" data-i="${i}" data-t="${t}">Claim</button>`
        : st === 'got' ? `<span class="ok"><svg viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg></span>` : st === 'prem' || (t === 1 && !d.pass.prem) ? svgI('lock', 'lk') : '';
      return `<div class="pc ${t ? 'prem' : 'free'} ${st}">${this.reward(PASS_REWARDS[i][t])}<div class="pc-b">${lab}</div></div>`;
    };
    return `<div class="p-head pop"><div><div class="p-t">Season 1</div><div class="p-s">Tier <b>${tier}</b> / ${PASS_TIERS}${tier < PASS_TIERS ? ` · ${Math.round(frac * PASS_XP)} / ${PASS_XP} XP to the next` : ' · all done!'}</div>`
      + `<div class="p-bar"><i style="width:${(tier >= PASS_TIERS ? 1 : frac) * 100}%"></i></div></div>`
      + `<div class="p-act">${ready ? `<button class="btn" data-act="claim-all">Claim all (${ready})</button>` : ''}${d.pass.prem ? '<span class="own big">Premium ✓</span>' : `<div class="p-prem"><span>Get Premium</span>${this.realBtn('pass')}</div>`}</div></div>`
      + `<div class="p-rows pop"><div class="p-lab"><span>Free</span><span class="pl">Premium</span></div><div class="p-strip">`
      + PASS_REWARDS.map((_, i) => `<div class="pt${i < tier ? ' reached' : ''}${i === tier ? ' cur' : ''}"><div class="pt-n">${i + 1}</div>${cell(i, 0)}${cell(i, 1)}</div>`).join('')
      + `</div></div><div class="note">Every match gives XP: it fills your level and the Pass. ${d.pass.prem ? '' : 'Premium rewards unlock with the Premium Pass (tiers you already reached are claimable at once).'}</div>`
      + (d.pass.prem ? '' : this.storeNote());
  },

  // ------------------------------------------------------------ Backpack
  /** (their ask, 2026-12-10, Rivals' way: "all of your extra loot goes here") only what you haven't
      opened yet: your boxes, capsules and packs, no tabs. Wraps, charms and finishers go on in the
      Weapons menu, name colours in the Shop */
  draw_backpack() {
    const have = BAG_IDS.filter(id => Progress.boxCount(id) > 0);
    if (!have.length) return '<div class="ms-empty pop">Nothing to open: the boxes, capsules and packs you get wait here until you open them.<button class="btn" data-act="goto" data-m="shop" data-tab="home">Visit the shop</button></div>';
    return '<div class="note top pop">Open some (one or many at once) and they land in the lobby in front of you.</div>'
      + `<div class="grid g6">${have.map(id => this.boxCard(id, 'mine')).join('')}</div>`;
  },

  // ------------------------------------------------------------ Tasks
  draw_tasks() {
    const s = Tasks.state(), list = DAILY_TASKS.concat([{ id: 'bonus', name: 'Complete all tasks', goal: DAILY_TASKS.length, reward: DAILY_BONUS }]);
    const daily = list.map(t => {
      const p = t.id === 'bonus' ? DAILY_TASKS.filter(x => s.got[x.id]).length : s.p[t.id] || 0, done = t.id === 'bonus' ? !!s.bonus : !!s.got[t.id];
      return `<div class="card tc pop${done ? ' done' : ''}"><div class="tc-ic">${TASK_ICONS[t.id]}</div><div class="tc-n">${t.name}</div><div class="tc-bar"><i style="width:${p / t.goal * 100}%"></i></div>`
        + `<div class="tc-p">${p} / ${t.goal}</div><div class="tc-r">${done ? `<svg class="ok" viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg>` : '×' + t.reward + CUBE_ICON}</div></div>`;
    }).join('');
    // weapon contracts (Rivals' way): every weapon's two ladders at their next step; the ones to
    // claim first, then the closest to done (or the most played)
    const rows = [], sort = this.conSort || 'close';
    for (const id of WRAP_WEAPONS) for (const tr of ['e', 't']) { const st = Progress.conState(id, tr); if (!st.done) rows.push({ id, tr, st }); }
    const rank = r => (r.st.ready ? 2 : r.st.reached ? 1 : 0), close = r => r.st.n / r.st.goal, played = r => (Settings.data.wstats[r.id] || {}).lt || 0;
    rows.sort((a, b) => rank(b) - rank(a) || (sort === 'played' ? played(b) - played(a) : close(b) - close(a)));
    const con = rows.map(({ id, tr, st }) => {
      const foot = st.ready ? `<button class="btn sm" data-act="claim-con" data-w="${id}" data-tr="${tr}">Claim</button>`
        : st.reached ? `<span class="cr-lk">${svgI('lock', 'lk')}Unlock it</span>` : `<div class="cr-r">${Progress.conIcon(id, st.r)}<span>${Progress.conRewardText(id, st.r)}</span></div>`;
      return `<div class="cr wc pop${st.reached ? ' done' : ''}"><div class="cr-n"><img class="cr-w" src="${UI.icons[id]}" alt=""><span>${WEAPON_DEFS[id].name}<span class="sub">${Progress.conName(id, tr)} · step ${st.i + 1} of ${CON_TRACKS[tr].steps.length}</span></span></div>`
        + `<div class="cr-bar"><i style="width:${Math.min(100, st.n / st.goal * 100)}%"></i></div><div class="cr-p">${Progress.conFmt(tr, Math.min(st.n, st.goal))} / ${Progress.conFmt(tr, st.goal)}</div>${foot}</div>`;
    }).join('');
    const sorts = [['close', 'Closest'], ['played', 'Most played']].map(([k, n]) => `<button class="chip${sort === k ? ' on' : ''}" data-act="con-sort" data-id="${k}">${n}</button>`).join('');
    return `<div class="sec-h pop">Daily Tasks<span class="sub">new in ${this.untilMidnight()}</span></div><div class="grid g4">${daily}</div>`
      + `<div class="sec-h pop">Weapon Contracts<span class="sub">every weapon's own: eliminations and playtime in matches</span><span class="chips sm">${sorts}</span></div>`
      + `<div class="crs">${con || '<div class="ms-empty pop">Every contract is done!</div>'}</div>`;
  },

  // ------------------------------------------------------------ the login reward popup
  /** once you're in the lobby: today's login reward, if it's waiting */
  maybeLogin() {
    if (!Progress.loginReady() || this.loginShown === Tasks.today()) return;
    this.loginShown = Tasks.today();
    setTimeout(() => { if (G.state === 'lobby' && !G.uiOpen) this.openLogin(); }, 900);
  },
  openLogin() {
    G.uiOpen = 'loginpop';
    Input.unlock();
    const el = $('loginpop');
    el.classList.remove('hidden', 'out');
    this.renderLogin();
    Sfx.play('click', 0.6);
  },
  renderLogin() {
    const el = $('loginpop');
    if (el.classList.contains('hidden')) return;
    el.querySelector('.lp-box').innerHTML = this.loginHtml(false);
    el.querySelectorAll('.pop').forEach((p, i) => p.style.setProperty('--i', i));
    if (!Progress.loginReady()) setTimeout(() => this.closeLogin(), 1100);
  },
  closeLogin() {
    if (G.uiOpen !== 'loginpop') return;
    const el = $('loginpop');
    el.classList.add('out');
    setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 170);
    G.uiOpen = null;
  }
};
