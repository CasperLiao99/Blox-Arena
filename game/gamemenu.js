/* =====================================================================
   gamemenu.js — the Esc menu, as Roblox's (their ask and screenshot,
   2026-12-17: "when player pressed Esc then this drop down ... instead of
   esc open settings I want it opens this like roblox and Leave button is
   back to website respawn is respawn character"). Roblox's layout, their
   style (Settings' own panels, tabs and keys). It drops in from the top
   over the dimmed game: tabs (People, Settings, Captures, Report, Help),
   and a bar at the bottom: Leave [L] (to the website's home), Respawn [R]
   and Resume [Esc]; with a controller Y, X and B.
     People: everyone in this server, you first, then your friends: the
   picture, the name, @username, and Mute (their chat and bubbles, till you
   leave the page; Roblox's mutes their voice), Inspect (View Avatar),
   Report, Block and Add Friend. At the top Invite Friends (the Party
   screen, from the lobby) and Mute All.
     Settings: our own Settings screen (their call: "dont need to make the
   settings"). Captures: a picture of the game (here, or Print Screen while
   you play), kept in this browser, to look at, save or delete. Report: a
   player in this server, or something wrong with the game, to the Owner
   and admins (server.js reportIn; they read them on the website's
   /reports). Help: the keys, as yours are set (binds.js).
     Respawn (Roblox's: you go down, and get up again at the start): in the
   lobby (online the server puts you down for everyone: 'lreset') and the
   shooting range. In the FFA server, when you're down, it's the Respawn
   button's. Never in a match's round, or while you watch one.
   ===================================================================== */
'use strict';

const GM_ICONS = {
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9c0-3.3 3.1-6 7-6s7 2.7 7 6zm15-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm1.2 2.1c2.3.5 3.8 2.5 3.8 4.9v2h-4c0-2.6-1-4.9-2.8-6.6.9-.3 2-.4 3-.3z',
  gear: 'M10.07 4.55L10.28 1.74L13.72 1.74L13.93 4.55A7.7 7.7 0 0 1 15.91 5.37L15.91 5.37L18.04 3.53L20.47 5.96L18.63 8.09A7.7 7.7 0 0 1 19.45 10.07L19.45 10.07L22.26 10.28L22.26 13.72L19.45 13.93A7.7 7.7 0 0 1 18.63 15.91L18.63 15.91L20.47 18.04L18.04 20.47L15.91 18.63A7.7 7.7 0 0 1 13.93 19.45L13.93 19.45L13.72 22.26L10.28 22.26L10.07 19.45A7.7 7.7 0 0 1 8.09 18.63L8.09 18.63L5.96 20.47L3.53 18.04L5.37 15.91A7.7 7.7 0 0 1 4.55 13.93L4.55 13.93L1.74 13.72L1.74 10.28L4.55 10.07A7.7 7.7 0 0 1 5.37 8.09L5.37 8.09L3.53 5.96L5.96 3.53L8.09 5.37A7.7 7.7 0 0 1 10.07 4.55ZM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0 -7z',
  camera: 'M9 4h6l1.6 2.2H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.2a2 2 0 0 1 2-2h3.4zm3 4.3a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2zm0 2.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z',
  flag: 'M4.5 2h2.2v20H4.5zM8 3h12l-2.8 4.8L20 12.6H8z',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 16.2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm1.4-5v.5h-2.7v-.8c0-1.5 1-2.2 1.8-2.8.6-.4 1-.8 1-1.4 0-.8-.7-1.3-1.6-1.3-1 0-1.6.6-1.9 1.5l-2.4-1C8.1 5.2 9.8 4 12 4c2.4 0 4.1 1.4 4.1 3.4 0 1.5-.9 2.3-1.7 2.9-.6.5-1 .9-1 1.9z',
  chat: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  shirt: 'M8.5 3 3 6l2 5 3-1.2V21h8V9.8l3 1.2 2-5-5.5-3c-.6 1.4-1.9 2.3-3.5 2.3S9.1 4.4 8.5 3z',
  block: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.5c1.7 0 3.3.6 4.6 1.6L6.1 16.6A7.5 7.5 0 0 1 12 4.5zm0 15c-1.7 0-3.3-.6-4.6-1.6L17.9 7.4A7.5 7.5 0 0 1 12 19.5z',
  addf: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9c0-3.3 3.1-6 7-6s7 2.7 7 6zM18 6h2v3h3v2h-3v3h-2v-3h-3V9h3z',
  tick: 'M9.5 16.2 4.8 11.5l-1.6 1.6 6.3 6.3L21 7.9l-1.6-1.6z',
  leave: 'M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2.5h8.5v-13H10zM8 7.5l1.8 1.8-1.5 1.5H15v2.4H8.3l1.5 1.5L8 16.5 3.5 12z',
  respawn: 'M12 3.5a8.5 8.5 0 1 1-8.3 10.3h2.6A6 6 0 1 0 8 7.6l2.6 2.6H3.4V3l2.8 2.8A8.5 8.5 0 0 1 12 3.5z',
  resume: 'M7 4.5v15l12.5-7.5z',
  trash: 'M9 2.5h6l1 2h4.5v2.3h-17V4.5H8zM5.5 8.5h13l-1 13h-11z',
  save: 'M10.8 3h2.4v9.6l3.4-3.4 1.7 1.7-6.3 6.3-6.3-6.3 1.7-1.7 3.4 3.4zM4 18.2h16V21H4z',
  back: 'M20 10.8H8.6l4.6-4.6L11.5 4.5 4 12l7.5 7.5 1.7-1.7-4.6-4.6H20z'
};
const gmSvg = (k, cls) => `<svg class="${cls || 'gmi'}" viewBox="0 0 24 24"><path d="${GM_ICONS[k]}"/></svg>`;
// muted: the chat bubble struck through (a dark gap under a white stroke)
const GM_MUTED = `<svg class="gmi" viewBox="0 0 24 24"><path d="${GM_ICONS.chat}"/><path d="M3.2 2.4 21.6 20.8" stroke="rgba(0,0,0,.55)" stroke-width="5" fill="none"/>`
  + '<path d="M3.2 2.4 21.6 20.8" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>';
const GM_TABS = [['people', 'People', 'people'], ['settings', 'Settings', 'gear'], ['caps', 'Captures', 'camera'], ['report', 'Report', 'flag'], ['help', 'Help', 'help']];
// what a player can be reported for (server.js REPORT_WHY keeps the same keys and says what each is)
const GM_WHY = [['cheat', 'Cheating or exploiting'], ['bully', 'Bullying or harassment'], ['chat', 'Swearing or rude chat'], ['name', 'A bad name or avatar'],
  ['scam', 'Scamming'], ['team', 'Teaming in Free For All'], ['other', 'Something else']];
const GM_CAP_MAX = 60;            // captures kept in this browser (the oldest go)
const GM_CAP_W = 1920;            // a capture's widest (px)

const GameMenu = {
  on: false,
  tab: 'people',
  el: null,
  ask: null,                // the box over it: { kind: 'leave' | 'respawn' | 'block', c }
  muted: new Set(),         // whose chat you don't see, till you leave the page: 'u:' + username (lowercased), a guest 'id:' + their id
  rows: new Map(),          // People: the rows drawn, key -> the person
  rep: { kind: 'p', id: 0, why: '', text: '', msg: '', ok: false, sending: 0 },
  caps: null,               // the captures, newest first ({ id, at, src, w, h, where }); null: not read yet
  view: 0,                  // the capture shown big (its id; 0: the grid)

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'gmenu'; el.className = 'hidden';
    el.innerHTML = '<div class="gm-wrap"><div class="gm-top"><div class="gm-tabs"></div></div><div class="gm-body"></div><div class="gm-bar"></div></div><div class="gm-ask hidden"></div>';
    document.body.appendChild(el);
    this.tabsEl = el.querySelector('.gm-tabs'); this.bodyEl = el.querySelector('.gm-body'); this.barEl = el.querySelector('.gm-bar'); this.askEl = el.querySelector('.gm-ask');
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-g]');
      if (b && el.contains(b) && !b.disabled) this.act(b.dataset.g, b, e);
      else if (e.target === el) this.close();          // (the dimmed game round it: as Resume)
      else if (e.target === this.askEl) this.closeAsk();   // (round the box: as its No)
    });
    el.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && b !== this.hov && !b.disabled) { this.hov = b; Sfx.play('hover', 0.3); } });
    // the Report tab's fields
    el.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.r; if (f === 'text') { this.rep.text = e.target.value; this.rep.msg = ''; this.repMsg(); } });
    el.addEventListener('change', e => {
      const f = e.target.dataset && e.target.dataset.r;
      if (f === 'id') this.rep.id = +e.target.value || 0;
      else if (f === 'why') this.rep.why = e.target.value;
      if (f) { this.rep.msg = ''; this.repMsg(); }
    });
    // (typing in it is for it: not the chat's keys, nor the game's)
    for (const t of ['keydown', 'keyup']) el.addEventListener(t, e => { if (e.code !== 'Escape' && e.target.closest('input, textarea, select')) e.stopPropagation(); });
    // Esc, L, R and Enter while it's open (before the game's own keys: ui.js)
    addEventListener('keydown', e => this.onKey(e), true);
    // Print Screen while you play: a capture (the browser gets it on the way up only)
    addEventListener('keyup', e => { if (e.code === 'PrintScreen' && !Chat.isTyping() && G.state !== 'studio' && G.player) this.snap(); });
  },

  // ---------------------------------------------------------------- open, shut
  toggle() { if (this.on) this.close(); else this.open(); },
  open(tab) {
    if (this.on || G.uiOpen || G.state === 'studio' || !G.player) return;
    G.uiOpen = 'gmenu'; this.on = true;
    Social.closeCard();
    Input.unlock();
    if (tab) this.tab = tab;
    this.ask = null; this.view = 0;
    this.askEl.classList.add('hidden');
    this.render();
    clearTimeout(this.el._t);
    this.el.classList.remove('hidden', 'out', 'in');
    void this.el.offsetWidth; this.el.classList.add('in');
    if (Net.online && Social.on) Social.refresh().then(() => { if (this.on) this.update(true); });   // (who of them are your friends now)
    clearInterval(this.tickT);
    this.tickT = setInterval(() => this.update(), 1000);                                          // (people come and go)
    Sfx.play('click', 0.6);
  },
  /** quiet: no sound; free: something else opens from it (the cursor stays) */
  close(quiet, free) {
    if (!this.on) return;
    this.on = false;
    clearInterval(this.tickT);
    if (G.uiOpen === 'gmenu' || G.uiOpen === 'soc') { if (G.uiOpen === 'soc') Social.closePop(); G.uiOpen = null; }
    this.ask = null;
    const el = this.el;
    el.classList.remove('in'); el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); this.askEl.classList.add('hidden'); }, 170);
    if (!free && G.state !== 'lobby' && G.state !== 'spec' && !Input.cursorFree()) Input.lock();
    if (!quiet) Sfx.play('click', 0.5);
  },
  onKey(e) {
    if (!this.on || G.uiOpen !== 'gmenu' || Binds.cap) return;
    const k = e.code, typing = !!(e.target && e.target.closest && e.target.closest('input, textarea, select'));
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'Escape') {
      stop();
      if (e.repeat) return;
      if (this.ask) this.closeAsk();
      else if (this.view) this.capBack();
      else this.close();
      return;
    }
    if (typing) return;
    if (k === 'KeyL' || k === 'KeyR' || ((k === 'Enter' || k === 'NumpadEnter') && this.ask)) {
      stop();
      if (e.repeat) return;
      if (k === 'KeyL') { if (this.ask && this.ask.kind === 'leave') this.yes(); else this.askLeave(); }
      else if (k === 'KeyR') { if (this.ask && this.ask.kind === 'respawn') this.yes(); else this.askRespawn(); }
      else this.yes();
    }
  },
  /** a controller's buttons while it's open (pad.js): A yes, B back, X Respawn, Y Leave */
  padTap(i) {
    if (!this.on || G.uiOpen !== 'gmenu') return;
    if (i === 0 && this.ask) this.yes();
    else if (i === 1) { if (this.ask) this.closeAsk(); else if (this.view) this.capBack(); else this.close(); }
    else if (i === 2) { if (this.ask && this.ask.kind === 'respawn') this.yes(); else this.askRespawn(); }
    else if (i === 3) { if (this.ask && this.ask.kind === 'leave') this.yes(); else this.askLeave(); }
  },

  // ---------------------------------------------------------------- drawing
  render() {
    this.tabsEl.innerHTML = GM_TABS.map(([k, n, i]) => `<button class="gm-tab${this.tab === k ? ' on' : ''}" data-g="tab" data-k="${k}">${gmSvg(i)}<span>${n}</span></button>`).join('');
    this.renderBar();
    this.renderBody(true);
  },
  /** the keys on the bottom bar: a controller's, the keyboard's, none on a touch screen */
  keys() { return Input.scheme === 'pad' ? ['Y', 'X', 'B'] : Input.scheme === 'touch' ? null : ['L', 'R', 'Esc']; },
  renderBar() {
    const k = this.keys(), why = this.respawnWhy();
    const b = (g, cls, label, i, key, tip) => `<button class="gm-b ${cls}" data-g="${g}"${tip ? ` title="${escapeHtml(tip)}"` : ''}>${k ? `<kbd>${key}</kbd>` : gmSvg(i)}<span>${label}</span></button>`;
    const html = b('leave', 'leave', 'Leave', 'leave', k && k[0], 'Back to the website')
      + b('respawn', why ? 'dis' : '', 'Respawn', 'respawn', k && k[1], why)
      + b('resume', 'go', 'Resume', 'resume', k && k[2], '');
    if (this.barEl._h !== html) { this.barEl._h = html; this.barEl.innerHTML = html; }
  },
  /** each second while it's open (and after anything changes): who's here, what Respawn can do */
  update(force) {
    if (!this.on) return;
    this.renderBar();
    if (this.tab === 'people') this.renderBody(force);
  },
  renderBody(force) {
    const html = this.tab === 'people' ? this.peopleHtml() : this.tab === 'caps' ? this.capsHtml() : this.tab === 'report' ? this.reportHtml() : this.helpHtml();
    if (!force && this.bodyEl._h === html) return;
    const fresh = force && this.bodyEl._tab !== this.tab + this.view;
    this.bodyEl._h = html; this.bodyEl._tab = this.tab + this.view;
    if (!fresh) this.bodyEl.classList.remove('rise');       // (the same page drawn again, a click in it: nothing rises in again)
    this.bodyEl.innerHTML = html;
    if (fresh) { this.bodyEl.classList.remove('rise'); void this.bodyEl.offsetWidth; this.bodyEl.classList.add('rise'); }
    if (this.tab === 'caps' && !this.caps) this.capsLoad();
  },
  go(tab) {
    if (tab === 'settings') { this.close(true, true); UI.toggleMenu(true); return; }       // (our own Settings screen: ui.js)
    if (this.tab === tab && !this.view) return;
    this.tab = tab; this.view = 0;
    this.tabsEl.querySelectorAll('.gm-tab').forEach(t => t.classList.toggle('on', t.dataset.k === tab));
    this.renderBody(true);
    Sfx.play('click', 0.45);
  },

  // ---------------------------------------------------------------- People
  /** you, then everyone else in this server (offline, the lobby's people): your friends first, then by name */
  people() {
    const list = [], meU = Account.user && Account.server ? Account.user.name : null;
    list.push({ me: true, key: 'me', id: 0, name: Account.user ? Account.shownName() : G.player.name, u: meU, uid: meU ? Account.user.id : null,
      colors: Avatar.of(Settings.data), paint: Settings.data.paint, dev: Net.online ? NET_DEV : null, bd: Progress.badgeOf(G.player) });
    const rest = [];
    if (Net.online) for (const p of Net.players.values())
      rest.push({ key: p.u ? 'u:' + p.u.toLowerCase() : 'id:' + p.id, id: p.id, name: p.name, u: p.u, uid: p.uid, colors: p.colors, paint: p.paint, dev: p.dev, bd: { lv: p.lv || 1, sk: p.sk || 0 }, p });
    else if (G.state === 'lobby') for (const a of G.agents) if (a.kind === 'npc')
      rest.push({ key: 'npc:' + a.name, npc: a, name: a.name, u: Progress.botProfile(a.name).user, colors: a.colors || Avatar.of({}), paint: a.paint, bd: Progress.badgeOf(a) });
    rest.sort((a, b) => (Social.isFriend(b.u) - Social.isFriend(a.u)) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return list.concat(rest);
  },
  peopleHtml() {
    const list = this.people(), others = list.filter(c => !c.me && !c.npc);
    this.rows = new Map(list.map(c => [c.key, c]));
    const allMuted = others.length > 0 && others.every(c => this.muted.has(c.key));
    const inv = G.state === 'lobby' ? '' : 'You can invite friends from the lobby.';
    return `<div class="gm-head"><div class="gm-ht">People<span class="gm-n0">${list.length}</span></div><div class="gm-hb">`
      + `<button class="gm-pill"${inv ? ` disabled title="${inv}"` : ''} data-g="invite">${gmSvg('addf')}<span>Invite Friends</span></button>`
      + `<button class="gm-pill${allMuted ? ' on' : ''}"${others.length ? '' : ' disabled title="Nobody else is here."'} data-g="muteall">${allMuted ? gmSvg('chat') : GM_MUTED}<span>${allMuted ? 'Unmute All' : 'Mute All'}</span></button>`
      + `</div></div><div class="gm-list">${list.map(c => this.rowHtml(c)).join('')}</div>`;
  },
  rowHtml(c) {
    const key = c.u ? c.u.toLowerCase() : '', rel = key ? Social.rel[key] : null, blocked = !!key && (rel === 'blocked' || Social.isBlocked(c.u));
    const online = Net.online && !c.me && !c.npc, paint = c.paint && PAINT_BY_ID[c.paint];
    const muted = this.muted.has(c.key);
    const ic = (g, svg, tip, off, on) => `<button class="gm-ic${on ? ' on' : ''}" data-g="${g}" title="${escapeHtml(tip)}"${off ? ' disabled' : ''}>${svg}</button>`;
    let acts;
    if (c.me) acts = ic('inspect', gmSvg('shirt'), 'Inspect your avatar');
    else {
      acts = ic('mute', muted ? GM_MUTED : gmSvg('chat'), !online ? 'Online only' : muted ? 'Unmute: see their chat again' : 'Mute: hide their chat', !online, muted)
        + ic('inspect', gmSvg('shirt'), 'Inspect their avatar')
        + ic('report', gmSvg('flag'), online ? 'Report' : 'Online only', !online)
        + ic('block', gmSvg('block'), !online ? 'Online only' : !c.u ? 'Guests can\'t be blocked' : !Social.on ? 'Log in to block' : blocked ? 'Unblock' : 'Block', !online || !c.u || !Social.on, blocked)
        + this.friendHtml(c, rel, blocked, online);
    }
    const nm = `<span class="gm-nm"${paint ? ` style="color:${paint.color}"` : ''}>${escapeHtml(c.name)}</span>`;
    const name = c.bd ? Progress.badgeHtml(c.bd.lv, c.bd.sk, nm) : nm;
    const prof = c.u && !c.npc && /^https?:$/.test(location.protocol);
    return `<div class="gm-row${c.me ? ' me' : ''}" data-k="${escapeHtml(c.key)}">`
      + `<img class="gm-pic" src="${UI.headshot({ colors: c.colors })}" alt="">`
      + `<div class="gm-id${prof ? ' link' : ''}"${prof ? ' data-g="prof" title="View their profile"' : ''}><div class="gm-n">${c.dev ? socSvg(c.dev, 'dv') : ''}${name}`
      + `${c.me ? '<span class="gm-tag">You</span>' : Social.isFriend(c.u) ? `<span class="gm-tag fr">${gmSvg('tick')}Friends</span>` : ''}</div>`
      + `<div class="gm-u">${c.u ? '@' + escapeHtml(c.u) : 'Guest'}</div></div>`
      + `<div class="gm-acts">${acts}</div></div>`;
  },
  friendHtml(c, rel, blocked, online) {
    if (!online) return '';
    if (!c.u) return '<button class="gm-add" disabled title="Guests can\'t have friends">Guest</button>';
    if (!Social.on) return `<button class="gm-add" disabled title="Log in to add friends">${gmSvg('addf')}<span>Add Friend</span></button>`;
    if (rel === 'friend') return `<button class="gm-add is" disabled>${gmSvg('tick')}<span>Friends</span></button>`;
    if (rel === 'out') return '<button class="gm-add sent" data-g="unreq" title="Click to take the request back"><span>Request Sent</span></button>';
    if (rel === 'in') return `<button class="gm-add go" data-g="accept" title="They asked to be your friend">${gmSvg('tick')}<span>Accept</span></button>`;
    if (blocked) return `<button class="gm-add" disabled title="You blocked them">${gmSvg('addf')}<span>Add Friend</span></button>`;
    return `<button class="gm-add go" data-g="addf">${gmSvg('addf')}<span>Add Friend</span></button>`;
  },
  /** someone's chat hidden (net.js onChat: their lines and their bubbles) */
  isMuted(p) { return !!p && this.muted.has(p.u ? 'u:' + p.u.toLowerCase() : 'id:' + p.id); },

  // ---------------------------------------------------------------- what a click does
  act(g, b, e) {
    const row = b.closest('.gm-row'), c = row ? this.rows.get(row.dataset.k) : null;
    switch (g) {
      case 'tab': this.go(b.dataset.k); return;
      case 'leave': this.askLeave(); return;
      case 'respawn': this.askRespawn(); return;
      case 'resume': this.close(); return;
      case 'yes': this.yes(); return;
      case 'no': this.closeAsk(); return;
      case 'invite':
        this.close(true, true);
        Party.tab = 'friends'; Party.q = '';
        Party.open();
        return;
      case 'muteall': {
        const others = [...this.rows.values()].filter(x => !x.me && !x.npc), all = others.every(x => this.muted.has(x.key));
        for (const x of others) { if (all) this.muted.delete(x.key); else this.muted.add(x.key); }
        UI.toast(all ? 'Everyone\'s chat shows again.' : 'Everyone here is muted: their chat won\'t show till you leave.');
        Sfx.play('click', 0.5); this.update(true);
        return;
      }
      case 'snap': this.snap(); return;
      case 'cap': this.view = +b.dataset.id || 0; this.renderBody(true); Sfx.play('click', 0.45); return;
      case 'capback': this.capBack(); return;
      case 'capsave': this.capSave(); return;
      case 'capdel': this.capDel(b); return;
      case 'rk': this.rep.kind = b.dataset.v === 'g' ? 'g' : 'p'; this.rep.msg = ''; this.renderBody(true); Sfx.play('click', 0.4); return;
      case 'send': this.repSend(); return;
      case 'keys': this.close(true, true); UI.toggleMenu(true); if (G.uiOpen === 'menu' && SetUI.tab !== 'keys') { SetUI.tab = 'keys'; SetUI.render(); } return;     // (Settings, Hotkeys)
    }
    if (!c) return;
    switch (g) {
      case 'prof': if (c.u) window.open(c.uid ? '/users/' + c.uid + '/profile' : '/profile/' + encodeURIComponent(c.u), '_blank'); return;
      case 'inspect': Social.openAvatar({ name: c.name }, c.me ? null : c.p || { colors: c.colors, wraps: (c.npc && c.npc.wraps) || {} }); return;
      case 'mute':
        if (this.muted.has(c.key)) this.muted.delete(c.key); else this.muted.add(c.key);
        UI.toast(this.muted.has(c.key) ? `${c.name} is muted: their chat won't show till you leave.` : `${c.name}'s chat shows again.`);
        Sfx.play('click', 0.5); this.update(true);
        return;
      case 'report':
        this.rep.kind = 'p'; this.rep.id = c.id; this.rep.msg = '';
        this.go('report');
        return;
      case 'block':
        if (Social.isBlocked(c.u) || Social.rel[c.u.toLowerCase()] === 'blocked') this.block(c, false);
        else this.openAsk('block', c);
        return;
      case 'addf': this.friend(c, 'freq', b); return;
      case 'accept': this.friend(c, 'facc', b); return;
      case 'unreq': this.friend(c, 'fdel', b); return;
    }
  },
  async friend(c, api, b) {
    b.disabled = true;
    const r = await Social.call(api, { name: c.u });
    if (!r.ok) UI.toast(r.error || 'That didn\'t work.');
    else {
      if (r.rel) Social.rel[c.u.toLowerCase()] = r.rel;
      UI.toast(api === 'freq' ? (r.rel === 'friend' ? `You and ${c.name} are friends now!` : `Friend request sent to ${c.name}.`) : api === 'facc' ? `You and ${c.name} are friends now!` : 'Request taken back.');
      Sfx.play(api === 'fdel' ? 'click' : 'equip', 0.5);
      Social.refresh();
    }
    this.update(true);
  },
  async block(c, on) {
    const key = c.u.toLowerCase(), r = await Social.call('block', { name: c.u, on: on ? 1 : 0 });
    if (!r.ok) { UI.toast(r.error || 'That didn\'t work.'); return; }
    if (on) Social.blocked.add(key); else Social.blocked.delete(key);
    Social.rel[key] = r.rel || (on ? 'blocked' : undefined);
    UI.toast(on ? `You blocked ${c.name}: you won't see their chat, and they can't send you friend requests or gifts.` : `${c.name} is unblocked.`);
    Social.refresh();
    this.update(true);
  },

  // ---------------------------------------------------------------- the box over it: Leave? Respawn? Block?
  openAsk(kind, c) {
    const k = this.keys(), m = G.state === 'match' || G.state === 'spec';
    const t = kind === 'leave' ? ['Leave the game?', 'You\'ll go back to the website.' + (m && G.state === 'match' ? ' You\'ll leave this match too.' : ''), 'Don\'t Leave', 'Leave', k && k[0]]
      : kind === 'respawn' ? ['Respawn?', 'Your character goes down and gets up again at the start.', 'Don\'t Respawn', 'Respawn', k && k[1]]
        : [`Block ${c.name}?`, 'You won\'t see their chat, and they can\'t send you friend requests or gifts. You can unblock them here or on the website.', 'Cancel', 'Block', null];
    this.ask = { kind, c };
    const back = k ? (Input.scheme === 'pad' ? 'B' : 'Esc') : '', go = k ? (Input.scheme === 'pad' ? 'A' : t[4] || 'Enter') : '';
    this.askEl.innerHTML = `<div class="gm-askbox"><div class="gm-askt">${escapeHtml(t[0])}</div><div class="gm-asks">${escapeHtml(t[1])}</div>`
      + `<div class="gm-askb"><button class="gm-ab" data-g="no">${back ? `<kbd>${back}</kbd>` : ''}<span>${t[2]}</span></button>`
      + `<button class="gm-ab ${kind === 'respawn' ? 'go' : 'bad'}" data-g="yes">${go ? `<kbd>${go}</kbd>` : ''}<span>${t[3]}</span></button></div></div>`;
    this.askEl.classList.remove('hidden', 'out');
    void this.askEl.offsetWidth;
    Sfx.play('click', 0.55);
  },
  closeAsk(quiet) {
    if (!this.ask) return;
    this.ask = null;
    const el = this.askEl;
    el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { if (!this.ask) { el.classList.add('hidden'); el.classList.remove('out'); } }, 150);
    if (!quiet) Sfx.play('click', 0.45);
  },
  yes() {
    const a = this.ask;
    if (!a) return;
    this.closeAsk(true);
    if (a.kind === 'leave') this.leave();
    else if (a.kind === 'respawn') this.respawn();
    else if (a.kind === 'block') this.block(a.c, true);
  },
  askLeave() { this.openAsk('leave'); },
  askRespawn() {
    const why = this.respawnWhy();
    if (why) { UI.toast(why); Sfx.play('empty', 0.5); return; }
    this.openAsk('respawn');
  },

  // ---------------------------------------------------------------- Leave, Respawn
  /** back to the website's home (Roblox's Leave goes to the app's home). A save still waiting goes first */
  leave() {
    this.close(true, true);
    Sfx.play('click', 0.6);
    try { Account.flush(); } catch (e) { /* (pagehide tries again) */ }
    if (/^https?:$/.test(location.protocol)) location.href = '/home';
    else location.reload();                              // (no website on file://: the start)
  },
  /** why Respawn can't be now ('' : it can) */
  respawnWhy() {
    const p = G.player;
    if (!p) return 'Not now.';
    if (G.state === 'lobby' || G.state === 'range') return p.alive ? '' : 'You\'re on your way back already.';
    if (G.state === 'match' && Combat.ffa && typeof FFA !== 'undefined' && FFA.on && !Match.watching) {
      if (p.alive) return 'Not while you\'re in the fight.';
      const wait = typeof FFA_RESPAWN !== 'undefined' && (p.backT || 0) > FFA_RESPAWN - 1;
      return Match.phase === 'fight' && !Match.joinPick && p.team && !wait ? '' : 'In a moment.';
    }
    if (G.state === 'match') return 'Not in a match.';
    if (G.state === 'spec') return 'Not while you\'re watching.';
    return 'Not now.';
  },
  respawn() {
    const why = this.respawnWhy();
    if (why) { UI.toast(why); return; }
    const p = G.player;
    this.close(true);
    if (G.state === 'lobby') { if (Net.online) Net.send({ t: 'lreset' }); else Combat.kill(p, null); }    // (online: the server puts you down for everyone: Lobby.netKill)
    else if (G.state === 'range') Combat.kill(p, null);                                                   // (range.js gets you up at its start)
    else Match.askRespawn();                                                                                // (the FFA server's: down, its Respawn)
  },

  // ---------------------------------------------------------------- Captures
  capsHtml() {
    if (this.view) {
      const c = (this.caps || []).find(x => x.id === this.view);
      if (!c) { this.view = 0; return this.capsHtml(); }
      return `<div class="gm-cv"><img src="${c.src}" alt=""><div class="gm-cvb"><button class="gm-pill" data-g="capback">${gmSvg('back')}<span>Back</span></button>`
        + `<div class="gm-cvt"><b>${escapeHtml(this.when(c.at))}</b><span>${escapeHtml(c.where || '')}${c.w ? ` · ${c.w}×${c.h}` : ''}</span></div>`
        + `<button class="gm-pill go" data-g="capsave">${gmSvg('save')}<span>Save</span></button><button class="gm-pill bad" data-g="capdel">${gmSvg('trash')}<span>Delete</span></button></div></div>`;
    }
    const list = this.caps || [];
    return `<div class="gm-head"><div class="gm-ht">Captures${this.caps ? `<span class="gm-n0">${list.length}</span>` : ''}</div><div class="gm-hb">`
      + `<button class="gm-pill go" data-g="snap">${gmSvg('camera')}<span>Take a Capture</span></button></div></div>`
      + `<div class="gm-sub">A picture of the game as it is behind this menu. Press Print Screen while you play to take one too. They're kept in this browser (the latest ${GM_CAP_MAX}).</div>`
      + (!this.caps ? '<div class="gm-empty">Loading…</div>'
        : !list.length ? `<div class="gm-empty">${gmSvg('camera')}<b>No captures yet</b></div>`
          : `<div class="gm-caps">${list.map(c => `<button class="gm-cap" data-g="cap" data-id="${c.id}"><img src="${c.src}" alt="" loading="lazy"><span>${escapeHtml(this.when(c.at))}</span></button>`).join('')}</div>`);
  },
  when(at) { return new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }); },
  /** where you are, for a capture's label */
  where() { return G.state === 'match' && Match.map ? Match.map.name || '' : G.state === 'range' ? 'Shooting Range' : G.state === 'lobby' ? 'Lobby' : ''; },
  /** the game as it is now (the 3D view: the screen's buttons aren't in it), kept */
  snap() {
    const r = World.renderer, cv = r && r.domElement;
    if (!cv || !cv.width) return;
    let src, w, h;
    try {
      World.render(World.lastVM);                      // (drawn again and read at once: the canvas keeps no copy of its last frame)
      const k = Math.min(1, GM_CAP_W / cv.width);
      w = Math.round(cv.width * k); h = Math.round(cv.height * k);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(cv, 0, 0, w, h);
      src = c.toDataURL('image/jpeg', 0.9);
    } catch (e) { UI.toast('That capture didn\'t work.'); return; }
    // the shutter: a white flash over the screen
    const f = document.createElement('div');
    f.className = 'gm-flash';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 400);
    Sfx.play('click', 0.8);
    const rec = { at: Date.now(), src, w, h, where: this.where() };
    this.capAdd(rec).then(() => {
      if (this.on && this.tab === 'caps') this.renderBody(true);
      else UI.toast('Capture taken: see it in the menu (Esc), Captures.');
    });
  },
  // (IndexedDB: a capture is too big for localStorage. No IndexedDB: kept till the page goes)
  db() {
    if (!this.dbP) this.dbP = new Promise((ok, no) => {
      try {
        const q = indexedDB.open('bloxarena.caps', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('caps', { keyPath: 'id', autoIncrement: true });
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      } catch (e) { no(e); }
    }).catch(() => null);
    return this.dbP;
  },
  async capsLoad() {
    if (this.capsP) return this.capsP;
    this.capsP = (async () => {
      const db = await this.db();
      let list = [];
      if (db) list = await new Promise(ok => {
        const out = [];
        try {
          const tx = db.transaction('caps');
          tx.objectStore('caps').openCursor(null, 'prev').onsuccess = e => { const c = e.target.result; if (c) { out.push(c.value); c.continue(); } else ok(out); };
          tx.onerror = () => ok(out);
        } catch (e) { ok(out); }
      });
      this.caps = list;
      if (this.on && this.tab === 'caps') this.renderBody(true);
    })();
    return this.capsP;
  },
  async capAdd(rec) {
    await this.capsLoad();
    const db = await this.db();
    if (db) {
      rec.id = await new Promise(ok => {
        try { const q = db.transaction('caps', 'readwrite').objectStore('caps').add(rec); q.onsuccess = () => ok(q.result); q.onerror = () => ok(0); } catch (e) { ok(0); }
      });
    }
    if (!rec.id) rec.id = Date.now();
    this.caps.unshift(rec);
    while (this.caps.length > GM_CAP_MAX) this.capGone(this.caps.pop().id);
  },
  async capGone(id) {
    const db = await this.db();
    if (db) try { db.transaction('caps', 'readwrite').objectStore('caps').delete(id); } catch (e) { /* ignore */ }
  },
  capBack() { this.view = 0; this.renderBody(true); Sfx.play('click', 0.45); },
  capSave() {
    const c = (this.caps || []).find(x => x.id === this.view);
    if (!c) return;
    const d = new Date(c.at), z = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = c.src;
    a.download = `Blox Arena ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
    Sfx.play('click', 0.5);
  },
  /** Delete: a second click does it */
  capDel(b) {
    if (!b.classList.contains('armed')) {
      b.classList.add('armed'); b.querySelector('span').textContent = 'Sure?';
      clearTimeout(this.delT); this.delT = setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.querySelector('span').textContent = 'Delete'; } }, 3000);
      Sfx.play('click', 0.45);
      return;
    }
    const id = this.view;
    this.caps = (this.caps || []).filter(x => x.id !== id);
    this.capGone(id);
    this.view = 0;
    this.renderBody(true);
    Sfx.play('click', 0.5);
  },

  // ---------------------------------------------------------------- Report
  reportHtml() {
    const R = this.rep, others = Net.online ? [...Net.players.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) : [];
    if (R.kind === 'p' && R.id && !Net.players.has(R.id)) R.id = 0;
    const head = `<div class="gm-head"><div class="gm-ht">Report</div></div>`
      + '<div class="gm-sub">What you send goes to the game\'s Owner and admins. A player\'s report shows them what that player said last in this server.</div>';
    if (!Net.online) return head + `<div class="gm-empty">${gmSvg('flag')}<b>Reports go to the game's server</b><span>You're playing offline.</span></div>`;
    const kinds = `<div class="gm-kinds"><button class="gm-kind${R.kind === 'p' ? ' on' : ''}" data-g="rk" data-v="p">${gmSvg('people')}<span>A player</span></button>`
      + `<button class="gm-kind${R.kind === 'g' ? ' on' : ''}" data-g="rk" data-v="g">${gmSvg('help')}<span>Something wrong with the game</span></button></div>`;
    const opt = (v, n, on) => `<option value="${escapeHtml(String(v))}"${on ? ' selected' : ''}>${escapeHtml(n)}</option>`;
    const form = R.kind === 'p'
      ? `<div class="gm-f2"><label class="gm-f"><span>Who?</span><select class="st-sel gm-sel" data-r="id">${opt(0, others.length ? 'Pick a player' : 'Nobody else is here', !R.id)}`
        + `${others.map(p => opt(p.id, p.name + (p.u ? ' (@' + p.u + ')' : ' (Guest)'), p.id === R.id)).join('')}</select></label>`
        + `<label class="gm-f"><span>What did they do?</span><select class="st-sel gm-sel" data-r="why">${opt('', 'Pick one', !R.why)}${GM_WHY.map(([k, n]) => opt(k, n, k === R.why)).join('')}</select></label></div>`
        + `<label class="gm-f"><span>Tell us more (if you like)</span><textarea data-r="text" maxlength="300" rows="4" placeholder="What happened?">${escapeHtml(R.text)}</textarea></label>`
      : `<label class="gm-f"><span>What's wrong?</span><textarea data-r="text" maxlength="300" rows="6" placeholder="What happened, and where?">${escapeHtml(R.text)}</textarea></label>`;
    return head + kinds + form + `<div class="gm-rf"><span class="gm-rmsg${R.ok ? ' ok' : ''}">${escapeHtml(R.msg)}</span>`
      + `<button class="gm-pill go" data-g="send"${R.sending ? ' disabled' : ''}>${gmSvg('flag')}<span>${R.sending ? 'Sending…' : 'Send Report'}</span></button></div>`;
  },
  repMsg() {
    const m = this.bodyEl.querySelector('.gm-rmsg');
    if (m) { m.textContent = this.rep.msg; m.classList.toggle('ok', !!this.rep.ok); }
  },
  repSend() {
    const R = this.rep;
    if (R.sending) return;
    const text = R.text.trim();
    R.ok = false;
    if (R.kind === 'p' && !R.id) R.msg = 'Pick who you\'re reporting.';
    else if (R.kind === 'p' && !R.why) R.msg = 'Pick what they did.';
    else if (R.kind === 'g' && text.length < 4) R.msg = 'Tell us what\'s wrong.';
    else R.msg = '';
    if (R.msg) { this.repMsg(); Sfx.play('empty', 0.5); return; }
    R.sending = Date.now();
    Net.send(R.kind === 'p' ? { t: 'report', kind: 'p', id: R.id, why: R.why, text } : { t: 'report', kind: 'g', text });
    clearTimeout(this.repT);
    this.repT = setTimeout(() => { if (R.sending) this.onReported({ ok: false, error: 'No answer from the server: try again in a moment.' }); }, 8000);
    if (this.tab === 'report') this.renderBody(true);
  },
  /** the server's answer ('rep': net.js) */
  onReported(m) {
    const R = this.rep;
    clearTimeout(this.repT);
    R.sending = 0;
    if (m.ok) { R.ok = true; R.msg = 'Thanks! Your report went to the Owner and admins.'; R.text = ''; R.why = ''; R.id = 0; Sfx.play('equip', 0.5); }
    else { R.ok = false; R.msg = String(m.error || 'That didn\'t send.'); Sfx.play('empty', 0.5); }
    if (this.on && this.tab === 'report') this.renderBody(true);
  },

  // ---------------------------------------------------------------- Help
  helpHtml() {
    const pad = Input.scheme === 'pad';
    const key = a => { const c = pad ? Binds.pad(a) : Binds.key(a); return c ? Binds.name(c) : (a.fixed && pad ? Binds.name(a.fixed) : ''); };
    // the sets of keys, each a box: The Game's own first, then binds.js's (only the keys there are)
    const sets = [['The Game', [['This menu', pad ? 'Menu' : 'Esc'], ['Chat', '/'], ['Capture', 'Print Screen'], ['Leave', pad ? 'Y' : 'L'], ['Respawn', pad ? 'X' : 'R']].map(([n, k]) => [n, k, ''])]]
      .concat(BIND_ACTS.map(([g, list]) => [g, list.filter(a => key(a)).map(a => [a.n, key(a), a.d || ''])]));
    // three columns, each box into the shortest so far (it scrolls down, never sideways)
    const cols = [[], [], []], hs = [0, 0, 0];
    for (const [g, rows] of sets) {
      const i = hs.indexOf(Math.min(...hs));
      cols[i].push(`<div class="gm-hg"><div class="gm-hgt">${escapeHtml(g)}</div>`
        + rows.map(([n, k, d]) => `<div class="gm-hr"${d ? ` title="${escapeHtml(d)}"` : ''}><span>${escapeHtml(n)}</span><kbd>${escapeHtml(k)}</kbd></div>`).join('') + '</div>');
      hs[i] += rows.length + 1.6;
    }
    return `<div class="gm-head"><div class="gm-ht">Help</div><div class="gm-hb"><button class="gm-pill" data-g="keys">${gmSvg('gear')}<span>Change Keys</span></button></div></div>`
      + `<div class="gm-sub">Your keys${pad ? ' on the controller' : ''}, as they're set now. Point at one to see what it does.</div>`
      + `<div class="gm-help">${cols.map(c => `<div class="gm-hc">${c.join('')}</div>`).join('')}</div>`;
  }
};
