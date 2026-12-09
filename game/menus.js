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
  wallet: 'M4 5h14a2 2 0 0 1 2 2v1h-6a3 3 0 0 0 0 6h6v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm10 4.5h8v3h-8a1.5 1.5 0 0 1 0-3z'
};
const svgI = (k, cls) => `<svg class="${cls || 'i'}" viewBox="0 0 24 24"><path d="${MB_ICONS[k]}"/></svg>`;
/* cube packs and the Premium Pass: real money (their ask: dollars where Rivals has Robux). Shown
   from these until the server says its own prices (server.js PRODUCTS: keep both the same). Cubes
   cost what Rivals' keys do in their video (their ask, 2026-12-09): 10 for $0.59 up to 1,100 for $37.49 */
const STORE_DEFAULT = { on: false, credit: false, items: [
  { id: 'cubes10', cubes: 10, usd: 0.59 }, { id: 'cubes40', cubes: 40, usd: 1.99, tag: '+19%' },
  { id: 'cubes450', cubes: 450, usd: 16.49, tag: '+61%' }, { id: 'cubes1100', cubes: 1100, usd: 37.49, tag: 'Best value' },
  { id: 'pass', pass: true, usd: 4.99 }] };
const SCREENS = {
  shop: { title: 'Shop', tabs: [['featured', 'Featured'], ['wraps', 'Wraps'], ['paints', 'Name Colors'], ['cubes', 'Cubes'], ['daily', 'Daily']] },
  pass: { title: 'Pass' },
  backpack: { title: 'Backpack', tabs: [['wraps', 'Wraps'], ['paints', 'Name Colors']] },
  tasks: { title: 'Tasks' }
};
const money = usd => '$' + usd.toFixed(2);
const cents = c => (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(2);       // (Credit: kept in cents)
const MODE_SUB = { '1v1': 'Duel', '2v2': 'Teams of 2', '3v3': 'Teams of 3', ffa: 'Free for all' };

const Menus = {
  screen: null, tab: null, wrapFilter: null, confirmFn: null,

  init() {
    const bar = $('mbar');
    const btns = [['backpack', 'Backpack'], ['weapons', 'Weapons'], ['tasks', 'Tasks'], ['shop', 'Shop'], ['pass', 'Pass'], ['settings', 'Settings']];
    bar.innerHTML = `<div class="mb-modes hidden" id="mb-modes">${QUEUE_STATIONS.map(s => `<button class="mm" data-play="${s.id}"><b>${escapeHtml(s.label)}</b><span>${MODE_SUB[s.id] || ''}</span></button>`).join('')}`
      + `<button class="mm" data-play="range"><b>Range</b><span>Practice</span></button></div>`
      + `<button class="mb-play" id="mb-play">${svgI('play')}PLAY</button>`
      + `<div class="mb-row">${btns.map(([k, n], i) => `<button class="mb" data-m="${k}" style="--i:${i}">${svgI(k)}<span>${n}</span><i class="dot hidden"></i></button>`).join('')}</div>`;
    $('mb-play').onclick = () => { if (this.search) this.stopSearch(); else { $('mb-modes').classList.toggle('hidden'); Sfx.play('click', 0.6); } };
    $('mb-search').onclick = e => { if (e.target.closest('.x')) this.stopSearch(); };
    bar.querySelectorAll('[data-play]').forEach(b => b.onclick = () => this.play(b.dataset.play));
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
    });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#mbar')) $('mb-modes').classList.add('hidden'); });
  },

  // ------------------------------------------------------------ bar
  /** every frame: the bar shows in the lobby when nothing is open; its dots count what you can claim */
  update(dt) {
    this.updateSearch(dt);
    // (not on a queue pad either: its VS bar has the bottom of the screen)
    const show = G.state === 'lobby' && !G.uiOpen && $('vsbar').classList.contains('hidden');
    if (show !== this.barOn) {
      this.barOn = show;
      $('mbar').classList.toggle('hidden', !show);
      if (!show) $('mb-modes').classList.add('hidden');
    }
    if (!show || (this.dotT = (this.dotT || 0) - dt) > 0) return;
    this.dotT = 0.5;
    const claimPass = Array.from({ length: PASS_TIERS }, (_, i) => [0, 1].filter(t => Progress.passState(i, t) === 'ready').length).reduce((a, b) => a + b, 0);
    const claimCon = Progress.conReady();
    this.setDot('pass', claimPass); this.setDot('tasks', claimCon); this.setDot('weapons', claimCon); this.setDot('shop', Progress.loginReady() ? 1 : 0);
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
    $('mb-modes').classList.add('hidden');
    Sfx.play('click', 0.7);
    if (G.state !== 'lobby' || G.uiOpen) return;
    if (id === 'range') { this.stopSearch(true); Range.enter(); return; }
    const st = QUEUE_STATIONS.find(s => s.id === id);
    if (!st || Lobby.myPad) return;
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
    else if (G.uiOpen === 'avatar') UI.closeAvatar();
    else if (G.uiOpen === 'servers') UI.closeServers();
    else if (G.uiOpen === 'armory') Armory.close(true);
    else if (G.uiOpen === 'menu' && !onPad) UI.toggleMenu(false);
    $('mb-modes').classList.add('hidden');            // (PLAY's list of modes)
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
    this.tab = tab || (S.tabs ? S.tabs[0][0] : null);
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
    if (showCr) cr.querySelector('span').textContent = cents(Account.credit());
    const top = body.scrollTop;
    body.innerHTML = this['draw_' + this.screen](this.tab);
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
      case 'goto': { const m = d.m, t = d.tab; if (d.f) this.wrapFilter = d.f; this.confirmClose(true); this.screen = null; G.uiOpen = null; this.open(m, t); return; }
      case 'wrap-filter': if (d.id !== this.wrapFilter) { this.wrapFilter = d.id; Sfx.play('click', 0.5); this.render(true); } return;
      case 'buy-wrap': { const w = WRAP_BY_ID[d.id]; this.confirm(`Buy the ${w.name} wrap?`, `It's for the ${WEAPON_DEFS[w.w].name}: put it on from the Backpack or the Weapons menu.`, w.price, () => Progress.buyWrap(d.id)); return; }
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
      case 'bp-wrap': {            // a wrap you own: on its weapon, or off again
        const w = WRAP_BY_ID[d.id];
        if (!w || !Progress.hasWrap(w.id)) return;
        Progress.setWrap(w.w, Settings.data.wrapOn[w.w] === w.id ? null : w.id);
        Sfx.play('equip', 0.6); this.render();
        return;
      }
      case 'set-paint': Progress.setPaint(d.id || null); Sfx.play('equip', 0.6); this.render(); return;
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
    if (it.pass && Settings.data.pass.prem) { this.confirmClose(true); this.render(); return; }
    const have = Account.credit(), c = Math.round(it.usd * 100), short = c - have, on = !!(Account.store && Account.store.on);
    mc.querySelector('.mc-t').textContent = 'Buy ' + (it.pass ? 'the Premium Pass' : it.cubes.toLocaleString() + ' Cubes') + '?';
    mc.querySelector('.mc-s').innerHTML = `<div class="mc-it">${it.pass ? '<span class="mc-pass">PREMIUM PASS</span>' : CUBE_ICON + '<b>' + it.cubes.toLocaleString() + '</b>'}<span class="mc-usd">${money(it.usd)}</span></div>`
      + `<div class="mc-cr">${svgI('wallet')}Your Credit: <b>${cents(have)}</b>${short > 0 ? ` · <span class="mc-short">you need ${cents(short)} more</span>` : ` · after: <b>${cents(have - c)}</b>`}</div>`;
    mc.querySelector('.mc-b').innerHTML = short > 0
      ? '<button class="btn dark" data-act="no">Not now</button>' + (on ? `<button class="btn usd" data-act="card-buy" data-id="${id}">Pay by card</button><button class="btn" data-act="credit-add">Add Credit</button>` : '')
      : `<button class="btn dark" data-act="no">Cancel</button><button class="btn" data-act="spend" data-id="${id}">Buy for ${money(it.usd)}</button>`;
    this.showBox(mc, !again);
  },
  /** Add Credit: the amounts, each one to Stripe's page (an account holds at most store.max) */
  creditAdd() {
    const s = Account.store || {}, mc = $('mscreen').querySelector('.mc'), have = Account.credit(), max = s.max || 20000;
    if (!Account.creditOk() || !this.screen) return;
    mc.querySelector('.mc-t').textContent = 'Add Credit';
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
  price(act, id, n) {
    const short = Progress.cubes() < n;
    return `<button class="pbtn${short ? ' short' : ''}" data-act="${act}" data-id="${id}">${CUBE_ICON}<b>${n}</b></button>`;
  },
  rar(r) { return `<span class="rar" style="--rc:${RARITIES[r].color}">${RARITIES[r].name}</span>`; },
  /** a reward's picture + words: { c } cubes, { w } a wrap, { n } a name colour */
  reward(r) {
    if (r.c) return `<div class="rw-ic">${CUBE_ICON}</div><div class="rw-n">×${r.c}</div>`;
    if (r.w) { const w = WRAP_BY_ID[r.w]; return `<div class="rw-ic"><img class="rl" src="${Wraps.roll(w)}" alt=""></div><div class="rw-n" style="color:${RARITIES[w.r].color}">${escapeHtml(w.name)}</div><div class="rw-w">${WEAPON_DEFS[w.w].name}</div>`; }
    if (r.n) return `<div class="rw-ic"><span class="pn" style="color:${PAINT_BY_ID[r.n].color}">Aa</span></div><div class="rw-n" style="color:${PAINT_BY_ID[r.n].color}">${escapeHtml(PAINT_BY_ID[r.n].name)}</div>`;
    return '';
  },
  /** a wrap's card (their reference): the rolled sheet on its rarity's colour, its weapon in the
      corner, the name; under it the price (shop), a check (owned), or nothing. mode 'shop', or
      'mine' (a click puts it on its weapon or takes it off) */
  wrapCard(w, mode) {
    const own = Progress.hasWrap(w.id), on = own && Settings.data.wrapOn[w.w] === w.id, mine = mode === 'mine' && own;
    const foot = mode === 'shop' || !own
      ? (own ? `<span class="wc-ck">${svgI('check')}</span>` : w.shop ? this.price('buy-wrap', w.id, w.price) : '<span class="wc-tag">PASS</span>')
      : on ? `<span class="wc-ck on">${svgI('check')}</span>` : '';
    return `<div class="wcard pop${on ? ' on' : ''}${mine ? ' click' : ''}${!own && mode !== 'shop' ? ' dim' : ''}" style="--rc:${RARITIES[w.r].color}"${mine ? ` data-act="bp-wrap" data-id="${w.id}"` : ''}`
      + ` title="${escapeHtml(w.name)} · ${WEAPON_DEFS[w.w].name} · ${RARITIES[w.r].name}${mine ? (on ? ' (click to take it off)' : ' (click to put it on)') : ''}">`
      + `<img class="wc-roll" src="${Wraps.roll(w)}" alt=""><div class="wc-wpn"><img src="${UI.icons[w.w]}" alt=""></div>`
      + `<div class="wc-n">${escapeHtml(w.name)}</div>${foot}</div>`;
  },
  paintCard(p, mode) {
    const own = Progress.hasPaint(p.id), on = Settings.data.paint === p.id, name = escapeHtml(Account.user ? Account.shownName() : G.player.name);
    const btn = mode === 'shop' ? (own ? '<span class="own">Owned</span>' : this.price('buy-paint', p.id, p.price))
      : `<button class="btn ${on ? 'dark' : ''}" data-act="set-paint" data-id="${on ? '' : p.id}">${on ? 'Take off' : 'Use'}</button>`;
    return `<div class="card it pop${on && mode === 'bp' ? ' sel' : ''}" style="--rc:${RARITIES[p.r].color}"><div class="it-pic pnm" style="color:${p.color}">${name}</div>`
      + `<div class="it-n">${escapeHtml(p.name)}</div>${this.rar(p.r)}<div class="it-b">${btn}</div></div>`;
  },
  /** today's shop picks: 4 wraps and 2 name colours, new at midnight */
  featured() {
    const day = Tasks.today();
    let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
    const take = (list, n) => { const a = list.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
    return { wraps: take(WRAPS.filter(w => w.shop), 4), paints: take(NAME_PAINTS.filter(p => p.shop !== false), 2) };
  },
  untilMidnight() {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), m = Math.max(0, Math.floor((next - now) / 60000));
    return `${Math.floor(m / 60)}h ${m % 60}m`;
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
    if (tab === 'featured') {
      const f = this.featured(), d = Settings.data;
      return `<div class="sec-h pop">Today's picks<span class="sub">new in ${this.untilMidnight()}</span></div>`
        + `<div class="grid g4 wgrid big">${f.wraps.map(w => this.wrapCard(w, 'shop')).join('')}</div>`
        + `<div class="row2"><div class="grid g2">${f.paints.map(p => this.paintCard(p, 'shop')).join('')}</div>`
        + `<div class="card promo pop" data-act="goto" data-m="pass"><div class="pr-t">PREMIUM PASS</div><div class="pr-s">${d.pass.prem ? 'You have it: claim your rewards!' : '30 tiers of extra rewards, Pass-only wraps and name colours'}</div>`
        + `<div class="pr-b">${d.pass.prem ? '<span class="own">Owned</span>' : this.realBtn('pass')}</div></div></div>`;
    }
    if (tab === 'wraps') {
      // a wrap is yours for one weapon (Rivals' way): one weapon's at a time, yours first
      const f = WRAP_WEAPONS.includes(this.wrapFilter) ? this.wrapFilter : Settings.data.loadout.find(k => WRAP_WEAPONS.includes(k)) || WRAP_WEAPONS[0];
      const chips = WRAP_WEAPONS.map(k => `<button class="chip${k === f ? ' on' : ''}${Progress.owns(k) ? '' : ' dim'}" data-act="wrap-filter" data-id="${k}">`
        + `<img src="${UI.icons[k]}" alt="">${WEAPON_DEFS[k].name}</button>`).join('');
      const list = WRAPS.filter(w => w.shop && w.w === f).sort((a, b) => a.r - b.r || a.price - b.price);
      return `<div class="sec-h pop">${svgI('wrap', 'sh-i')}Wraps<span class="sub">each one is for its own weapon</span></div><div class="chips pop">${chips}</div>`
        + `<div class="grid g7 wgrid">${list.map(w => this.wrapCard(w, 'shop')).join('')}</div>`;
    }
    if (tab === 'paints') return `<div class="sec-h pop">Name Colors<span class="sub">your name in the lobby and the chat</span></div><div class="grid g4">${NAME_PAINTS.filter(p => p.shop !== false).map(p => this.paintCard(p, 'shop')).join('')}</div>`;
    if (tab === 'cubes') {
      const packs = (Account.store || STORE_DEFAULT).items.filter(x => x.cubes);
      return `<div class="sec-h pop">Cubes<span class="sub">for weapons, wraps and name colours</span></div>`
        + `<div class="grid g4">${packs.map((p, i) => `<div class="card pack pop" style="--k:${i}">${p.tag ? `<span class="tagp">${p.tag}</span>` : ''}<div class="pk-c">${CUBE_ICON.repeat(Math.min(4, i + 1))}</div>`
          + `<div class="pk-n">${p.cubes.toLocaleString()}</div><div class="pk-s">cubes</div>${this.realBtn(p.id)}</div>`).join('')}</div>${this.storeNote()}`;
    }
    if (tab === 'daily') return this.loginHtml(true);
    return '';
  },
  /** the 7 login days (inShop: the Daily tab; else the popup) */
  loginHtml(inShop) {
    const n = Progress.loginDay(), ready = Progress.loginReady();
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
  draw_backpack(tab) {
    const d = Settings.data;
    if (tab === 'wraps') {
      const mine = WRAPS.filter(w => d.wraps.includes(w.id));
      if (!mine.length) return `<div class="ms-empty pop">No wraps yet. <button class="btn" data-act="goto" data-m="shop" data-tab="wraps">Visit the shop</button></div>`;
      // by weapon (a wrap only goes on its own): a click puts it on, another takes it off
      return '<div class="note top pop">Click a wrap to put it on its weapon, click it again to take it off.</div>'
        + WRAP_WEAPONS.filter(k => mine.some(w => w.w === k)).map(k => `<div class="sec-h pop"><img class="sh-w" src="${Progress.wrapIcon(k, Progress.wearOf(k))}" alt="">${WEAPON_DEFS[k].name}`
          + `<span class="sub">${d.wrapOn[k] === '*' ? 'Random wrap' : d.wrapOn[k] ? escapeHtml(WRAP_BY_ID[d.wrapOn[k]].name) + ' on' : 'no wrap on'}</span></div>`
          + `<div class="grid g7 wgrid">${mine.filter(w => w.w === k).map(w => this.wrapCard(w, 'mine')).join('')}</div>`).join('');
    }
    const mine = NAME_PAINTS.filter(p => d.paints.includes(p.id));
    if (!mine.length) return `<div class="ms-empty pop">No name colours yet. <button class="btn" data-act="goto" data-m="shop" data-tab="paints">Visit the shop</button></div>`;
    return `<div class="grid g4">${mine.map(p => this.paintCard(p, 'bp')).join('')}</div>`;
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
