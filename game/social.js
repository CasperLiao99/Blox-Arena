/* =====================================================================
   social.js — friends, the player card, gifts and private servers in the
   game (their ask, 2026-12-09: "a new friend system like Roblox" and
   private servers "the same as Roblox"). The server keeps them on the
   accounts (server.js SOCIAL); the website (game/site.js) has the full
   pages: profiles, friends, your private server's settings, your account.
   Guests can't have friends; anyone can join a private server by its link.
   ===================================================================== */
'use strict';

const SOC_ICONS = {
  pc: 'M3 4h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v8h16V6z',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h8V5zm3 14h2v1.5h-2z',
  pad: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 3v12h14V6zm6 13h2v1h-2z',
  friend: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9c0-3.3 3.1-6 7-6s7 2.7 7 6zm15-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm1.2 2.1c2.3.5 3.8 2.5 3.8 4.9v2h-4c0-2.6-1-4.9-2.8-6.6.9-.3 2-.4 3-.3z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z',
  gear: 'M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z'
};
const socSvg = (k, cls) => `<svg class="${cls || 'si'}" viewBox="0 0 24 24"><path d="${SOC_ICONS[k] || MB_ICONS[k]}"/></svg>`;
const socIcon = k => `<div class="soc-ic">${socSvg(k)}</div>`;
/* the player card's buttons: the label on the left, a big white icon on the right (Rivals' card,
   their ask, 2026-12-09: its Image #1; our look) */
const PC_ICONS = {
  addf: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9c0-3.3 3.1-6 7-6s7 2.7 7 6zM18 6h2v3h3v2h-3v3h-2v-3h-3V9h3z',
  unf: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9c0-3.3 3.1-6 7-6s7 2.7 7 6zm13-11h8v2h-8z',
  eye: 'M12 5C7 5 3 9.5 2 12c1 2.5 5 7 10 7s9-4.5 10-7c-1-2.5-5-7-10-7zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  open: 'M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14zM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  shirt: 'M8.5 3 3 6l2 5 3-1.2V21h8V9.8l3 1.2 2-5-5.5-3c-.6 1.4-1.9 2.3-3.5 2.3S9.1 4.4 8.5 3z',
  block: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.5c1.7 0 3.3.6 4.6 1.6L6.1 16.6A7.5 7.5 0 0 1 12 4.5zm0 15c-1.7 0-3.3-.6-4.6-1.6L17.9 7.4A7.5 7.5 0 0 1 12 19.5z'
};
/** a card icon; 'duel' is two guns crossed (from the menu bar's weapons icon) */
// a pistol pointing right, its back at 0,0: two of them, mirrored, cross for Challenge
const PC_GUN = 'M0 -2H18.5V-2.8H19.7V-2H21V1.4H7.4Q6.7 3.8 5 3.8V3.1Q5.9 3 6.2 1.4H4.6L3.5 7.6H0.2L1.2 1.4H0Z';
const pcSvg = k => k === 'duel'
  ? `<svg class="pci" viewBox="0 0 24 24"><g transform="translate(2 19) rotate(-45) scale(.92)"><path d="${PC_GUN}"/></g>`
    + `<g transform="matrix(-1 0 0 1 24 0)"><g transform="translate(2 19) rotate(-45) scale(.92)"><path d="${PC_GUN}"/></g></g></svg>`
  : `<svg class="pci" viewBox="0 0 24 24"><path d="${PC_ICONS[k] || SOC_ICONS[k] || MB_ICONS[k]}"/></svg>`;

const Social = {
  on: false,              // the server keeps accounts and you're logged in to one
  data: null,             // /api/friends: { me, f, i, o, b, pr, max, ps, gifts }
  friends: new Set(), blocked: new Set(),     // lowercased usernames
  rel: {},                // username (lowercased) -> you and them (server.js relOf)
  card: null,             // the open player card: { id: their id here (0: you), u, name }
  psData: null,           // /api/ps (the Servers list)
  duelTo: null,           // your challenge out: { id, name, until (performance.now() ms) }
  duelsIn: new Map(),     // challenges to you: their id -> { name, colors, until, el }

  init() {
    const card = this.cardEl = document.createElement('div');
    card.id = 'pcard'; card.className = 'hidden';
    document.body.appendChild(card);
    const pop = this.popEl = document.createElement('div');
    pop.id = 'socpop'; pop.className = 'ov hidden';
    document.body.appendChild(pop);
    pop.addEventListener('mousedown', e => { if (e.target === pop) this.closePop(); });
    // a click anywhere else closes the card; Esc closes the card / the popup before anything else
    addEventListener('mousedown', e => {
      if (this.card && !card.contains(e.target) && !e.target.closest('#plist .pr') && !pop.contains(e.target)) this.closeCard();
    }, true);
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || Chat.isTyping()) return;
      if (G.uiOpen === 'soc') { this.closePop(); e.stopImmediatePropagation(); }
      else if (this.card) { this.closeCard(); e.stopImmediatePropagation(); }
      else if (PlayerCtl.watchA) { this.stopWatch(); e.stopImmediatePropagation(); }
      else if (G.state === 'spec' && !G.uiOpen) { Spec.stop(); e.stopImmediatePropagation(); }      // (watching a match: back to the lobby)
    }, true);
    // challenges to you: at the top, over the toasts (which skip it: Tasks.toast)
    const dl = this.duelEl = document.createElement('div');
    dl.id = 'duels';
    $('toasts').prepend(dl);
  },

  /** logged in to the server's accounts: your friends, gifts waiting, your pictures for the website */
  start() {
    this.on = !!(Account.server && Account.token && Account.user);
    if (!this.on) return;
    this.refresh();
    this.claimGifts();
    this.sendPic();
  },
  call(name, body) {
    return api('POST', name, Object.assign({ token: Account.token }, body || {}))
      .then(r => r || { ok: false, error: 'Couldn\'t reach the game server: try again in a moment.' });
  },
  async refresh() {
    if (!this.on) return;
    const r = await this.call('friends');
    if (!r.ok) return;
    this.data = r;
    this.friends = new Set(r.f.map(c => c.n.toLowerCase()));
    this.blocked = new Set(r.b.map(c => c.n.toLowerCase()));
    for (const c of r.f) this.rel[c.n.toLowerCase()] = 'friend';
    for (const c of r.i) this.rel[c.n.toLowerCase()] = 'in';
    for (const c of r.o) this.rel[c.n.toLowerCase()] = 'out';
    for (const c of r.b) this.rel[c.n.toLowerCase()] = 'blocked';
    UI.plistT = 0;                                   // (the player list's friend marks)
    if (G.uiOpen === 'servers') this.renderServers();
    if (this.card) this.renderCard();
  },
  isFriend(u) { return !!u && this.friends.has(u.toLowerCase()); },
  isBlocked(u) { return !!u && this.blocked.has(u.toLowerCase()); },

  /** the server: something of yours changed (net.js 'soc'). note: a friend request, accepted, a
      gift, added to a private server; on: a friend came, went or moved */
  onPush(m) {
    // (who: their Display Name, and their @username when it's another)
    const un = String(m.from || '').slice(0, 20), dn = String(m.dn || '').slice(0, 20);
    const from = escapeHtml(dn || un) + (dn && un && dn !== un ? ` <span class="tn-u">@${escapeHtml(un)}</span>` : '');
    const n = {
      req: ['Friend Request', `<b>${from}</b> wants to be friends. Click their name in the player list, or see Friends on the website.`, 'friend'],
      acc: ['New Friend', `You and <b>${from}</b> are friends now!`, 'friend'],
      gift: ['A Gift!', `<b>${from}</b> sent you a gift.`, 'gift'],
      ps: ['Private Server', `<b>${from}</b> let you into their private server: find it in the server list.`, 'lock']
    }[m.note];
    if (n) { Tasks.toast(n[0], n[1], socIcon(n[2])); Sfx.play('click', 0.6); }
    if (m.note === 'gift') this.claimGifts();
    clearTimeout(this.refT);
    this.refT = setTimeout(() => { this.refresh(); if (G.uiOpen === 'servers') this.loadServers(); }, 250);
  },

  /** gifts your friends sent: into your Backpack, then the server lets them go */
  async claimGifts() {
    if (!this.on) return;
    const r = await this.call('gifts');
    if (!r.ok || !Array.isArray(r.gifts) || !r.gifts.length) return;
    const d = Settings.data, ids = [];
    for (const g of r.gifts) {
      ids.push(String(g.id));
      const w = WRAP_BY_ID[g.item];
      if (!w) continue;
      if (!d.wraps.includes(w.id)) d.wraps.push(w.id);
      Tasks.toast('Gift from ' + escapeHtml(String(g.dn || g.from || 'a friend')),
        `The <b>${escapeHtml(w.name)}</b> wrap for the ${escapeHtml(WEAPON_DEFS[w.w].name)} is in your Backpack!`, socIcon('gift'));
    }
    Settings.save();
    await Account.sync();                       // (in your save on the server first, then they go)
    await this.call('giftok', { ids });
  },

  /** your avatar's pictures for your profile on the website (the game draws them: the server can't),
      whenever your look changed */
  sendPic() {
    if (!this.on) return;
    const s = Settings.data, colors = { skin: s.skin, shirt: s.shirt, pants: s.pants };
    const key = 'bloxarena.pic.' + Account.user.name.toLowerCase(), look = [colors.skin, colors.shirt, colors.pants].join();
    if (lsGet(key) === look) return;
    const head = UI.headshot({ colors }), body = this.bodyShot(colors);
    if (!head || !body) return;
    this.call('pic', { head, body }).then(r => { if (r.ok) lsSet(key, look); });
  },
  /** a picture of a whole avatar, standing (its colours), 200 x 300 */
  bodyShot(colors) {
    this.bodies = this.bodies || {};
    const key = [colors.skin, colors.shirt, colors.pants].join();
    if (this.bodies[key]) return this.bodies[key];
    if (!UI.headScene) UI.headshot({ colors });            // (its lit scene)
    const rig = Assets.makeRig('r15', colors), an = new Animator(rig);
    an.play('base', 'idle', { fade: 0 }); an.update(0.4); an.apply();
    rig.root.rotation.y = Math.PI + 0.35;
    UI.headScene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root), mid = box.getCenter(new THREE.Vector3()), h = box.max.y - box.min.y;
    const cam = new THREE.PerspectiveCamera(30, 2 / 3, 0.05, 50);
    cam.position.set(mid.x, mid.y + h * 0.04, mid.z + h * 2.05);
    cam.lookAt(mid.x, mid.y, mid.z);
    const url = UI.renderToImage(UI.headScene, cam, 200, 300, true);
    UI.headScene.remove(rig.root);
    return (this.bodies[key] = url);
  },

  // ---------------------------------------------------------------- the player card (the player list)
  /** a player list row was clicked: their card slides out beside it (again: it closes) */
  openCard(row) {
    const id = +row.dataset.id || 0;
    if (this.card && this.card.id === id) { this.closeCard(); return; }
    const p = id ? Net.players.get(id) : null;
    if (id && !p) return;
    const u = id ? p.u : (Account.user && Account.server ? Account.user.name : null);
    this.card = { id, u, uid: id ? p.uid : (Account.user && Account.server ? Account.user.id : null), name: id ? p.name : (Account.user ? Account.shownName() : G.player.name), row };
    this.blockAsk = false;
    this.renderCard();
    // (rects are screen pixels; the page is zoomed by UI.scale, so the card's own are those over it)
    const el = this.cardEl, z = UI.scale || 1, r = row.getBoundingClientRect(), list = $('plist').getBoundingClientRect();
    clearTimeout(el._t);
    el.classList.remove('hidden', 'out', 'in');
    el.style.right = ((innerWidth - list.left) / z + 8) + 'px';
    el.style.top = Math.max(8, Math.min(innerHeight / z - el.offsetHeight - 8, (r.top - 6) / z)) + 'px';
    void el.offsetWidth; el.classList.add('in');
    Sfx.play('click', 0.5);
    if (u && this.on && !id) this.rel[u.toLowerCase()] = 'self';
    else if (u && this.on) this.call('profile', { name: u }).then(r => { if (r.ok) { this.rel[u.toLowerCase()] = r.rel; if (this.card && this.card.u === u) this.renderCard(); } });
  },
  closeCard() {
    if (!this.card) return;
    this.card = null;
    const el = this.cardEl;
    el.classList.remove('in'); el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 150);
  },
  /** the card: their picture, their name and @username, and Add Friend, Challenge (or Spectate: they're
      in a match), View Profile, View Avatar, Send Gift, Block (Roblox's card, our colours) */
  renderCard() {
    const c = this.card;
    if (!c) return;
    const p = c.id ? Net.players.get(c.id) : null;
    if (c.id && !p) { this.closeCard(); return; }
    const me = !c.id, u = c.u, key = u ? u.toLowerCase() : '', rel = me ? 'self' : (this.rel[key] || (this.isFriend(u) ? 'friend' : 'none'));
    const colors = me ? G.player.colors : p.colors, web = Net.enabled && Account.server;
    const b = (a, cls, label, icon, dis, title) => `<button class="btn pc-b ${cls}" data-a="${a}"${dis ? ' disabled' : ''}${title ? ` title="${escapeHtml(title)}"` : ''}>`
      + `<span>${label}</span>${pcSvg(icon)}</button>`;
    let friend = '';
    if (!me) {
      if (!u) friend = b('friend', 'grey', 'Add Friend', 'addf', true, 'Guests can\'t have friends');
      else if (!this.on) friend = b('friend', 'grey', 'Add Friend', 'addf', true, 'Log in to have friends');
      else if (rel === 'friend') friend = b('unfriend', 'grey', 'Unfriend', 'unf');
      else if (rel === 'out') friend = b('cancel', 'grey', 'Request Sent', 'close', false, 'Click to take it back');
      else if (rel === 'in') friend = b('accept', 'green', 'Accept Friend', 'check');
      else friend = b('friend', 'green', 'Add Friend', 'addf', rel === 'blocked');
    }
    // in a match: Spectate (through their eyes, from here: spectate.js); otherwise Challenge (a 1v1).
    // (p.m: the server's word, from the map vote on; w 2: their game says it's in one)
    const inMatch = !!p && (!!p.m || p.w === 2);
    const where = !p ? '' : inMatch ? 'In a match' : p.w === 1 ? 'In the Shooting Range' : p.w === 3 ? 'Spectating a match' : '';
    let duel = '';
    if (!me && inMatch) duel = b('spec', 'orange', 'Spectate', 'eye', !Net.online, Net.online ? 'Watch their match through their eyes' : 'Offline');
    else if (!me) {
      const sent = this.duelTo && this.duelTo.id === c.id, got = this.duelsIn.has(c.id);
      const busy = G.state !== 'lobby' || !!Match.vote || !!Net.match;
      if (got) duel = b('duela', 'orange', 'Accept Challenge', 'duel', busy);
      else if (sent) duel = b('duelc', 'orange', 'Challenge Sent', 'duel', false, 'Click to take it back');
      else duel = b('duel', 'orange', 'Challenge', 'duel', !Net.online || busy || rel === 'blocked',
        rel === 'blocked' ? 'You blocked them' : busy ? 'You\'re busy' : 'Challenge them to a 1v1');
    }
    c.html = `<div class="pc-top"><img class="pc-pic" src="${UI.headshot({ colors })}" alt="">`
      + `<div class="pc-id"><div class="pc-n">${escapeHtml(c.name)}</div><div class="pc-u">${u ? '@' + escapeHtml(u) : 'Guest'}</div>`
      + `${rel === 'friend' ? `<div class="pc-f">${socSvg('friend')} Friends</div>` : where ? `<div class="pc-w">${where}</div>` : ''}</div></div>`
      + `<div class="pc-btns">${friend}${duel}`
      + b('profile', 'blue', 'View Profile', 'open', !u || !web, !u ? 'Guests have no profile' : '')
      + b('avatar', 'blue', 'View Avatar', 'shirt')
      + (me ? '' : b('gift', 'purple', 'Send Gift', 'gift', !this.on || rel !== 'friend', rel === 'friend' ? '' : 'You can send gifts to your friends'))
      + (me ? '' : b('block', 'red', rel === 'blocked' ? 'Unblock' : this.blockAsk ? 'Block? Click again' : 'Block', 'block', !u || !this.on))
      + '</div>';
    if (this.cardEl.innerHTML !== c.html) {
      this.cardEl.innerHTML = c.html;
      this.cardEl.querySelectorAll('button[data-a]').forEach(btn => {
        btn.addEventListener('mouseenter', () => Sfx.play('hover', 0.5));
        btn.onclick = () => this.cardAct(btn.dataset.a, btn);
      });
    }
  },
  async cardAct(a, btn) {
    const c = this.card;
    if (!c) return;
    const p = c.id ? Net.players.get(c.id) : null, u = c.u, key = u ? u.toLowerCase() : '';
    const done = r => { if (!r.ok) Chat.system(r.error || 'That didn\'t work.'); else if (r.rel) this.rel[key] = r.rel; this.refresh(); this.renderCard(); };
    switch (a) {
      case 'friend': btn.disabled = true; done(await this.call('freq', { name: u })); break;
      case 'accept': btn.disabled = true; done(await this.call('facc', { name: u })); break;
      case 'cancel': case 'unfriend': btn.disabled = true; done(await this.call('fdel', { name: u })); break;
      case 'block':
        if (this.rel[key] === 'blocked') { done(await this.call('block', { name: u, on: 0 })); break; }
        if (!this.blockAsk) { this.blockAsk = true; this.renderCard(); clearTimeout(this.blockT); this.blockT = setTimeout(() => { this.blockAsk = false; this.renderCard(); }, 3000); break; }
        this.blockAsk = false;
        { const r = await this.call('block', { name: u, on: 1 }); done(r); if (r.ok) Chat.system(`You blocked ${u}: you won't see their chat, and they can't send you friend requests or gifts.`); }
        break;
      case 'spec': if (p) { this.closeCard(); Spec.ask(p); } break;
      case 'duel': if (p) this.duelSend(p); break;
      case 'duelc': this.duelBack(); break;
      case 'duela': if (p) this.duelAnswer(p.id, true); break;
      // (a tab of this game's own website: no 'noopener', so a login kept only for this tab
      // (sessionStorage) goes with it)
      case 'profile': if (u) window.open(c.uid ? '/users/' + c.uid + '/profile' : '/profile/' + encodeURIComponent(u), '_blank'); break;
      case 'avatar': this.openAvatar(c, p); break;
      case 'gift': this.openGift(u); break;
    }
  },

  // ---------------------------------------------------------------- challenges (a 1v1; server.js duel*)
  /** Challenge: they get 20 s to accept (the server says how it went: duelSays) */
  duelSend(p) {
    if (!Net.online || G.state !== 'lobby' || Match.vote || Net.match) return;
    Net.send({ t: 'duel', id: p.id });
    Sfx.play('click', 0.7);
  },
  /** take your challenge back */
  duelBack() {
    if (!this.duelTo) return;
    Net.send({ t: 'duelc' });
    this.duelTo = null;
    if (this.card) this.renderCard();
  },
  /** what became of your challenge (st): sent, no (declined), late (no answer), busy (in a match),
      blocked, gone (left the server) */
  duelSays(m) {
    const p = Net.players.get(m.id), name = p ? p.name : 'They';
    if (m.st === 'sent') {
      this.duelTo = { id: m.id, name, until: performance.now() + 20000 };
      Tasks.toast('Challenge Sent', `Waiting for <b>${escapeHtml(name)}</b> to accept your 1v1…`, `<div class="soc-ic">${pcSvg('duel')}</div>`);
    } else {
      if (this.duelTo && this.duelTo.id === m.id) this.duelTo = null;
      const say = { no: `${name} declined your challenge.`, late: `${name} didn't answer your challenge.`, busy: `${name} is in a match.`,
        blocked: `You can't challenge ${name}.`, gone: `${name} left the server.` }[m.st];
      if (say) { UI.toast(say); Chat.system(say); }
    }
    if (this.card) this.renderCard();
  },
  /** someone challenged you: a box at the top with Accept and Decline, and how long you have */
  duelIn(m) {
    const p = Net.players.get(m.id);
    if (!p || (p.u && this.isBlocked(p.u))) { if (p) Net.send({ t: 'dueln', id: m.id, ok: 0 }); return; }
    this.duelGone({ id: m.id });
    const ms = clamp(+m.ms || 20000, 1000, 30000), d = { name: p.name, colors: p.colors, until: performance.now() + ms };
    const el = d.el = document.createElement('div');
    el.className = 'dl';
    el.innerHTML = `<img src="${UI.headshot({ colors: p.colors })}" alt=""><div class="dl-t"><div class="dl-n">${pcSvg('duel')}<span><b>${escapeHtml(p.name)}</b> challenged you to a 1v1!</span></div>`
      + `<div class="dl-bar"><i style="animation-duration:${ms}ms"></i></div></div>`
      + `<button class="btn sm" data-ok>ACCEPT</button><button class="btn sm no" data-no>DECLINE</button>`;
    el.querySelector('[data-ok]').onclick = () => this.duelAnswer(m.id, true);
    el.querySelector('[data-no]').onclick = () => this.duelAnswer(m.id, false);
    el.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
    this.duelEl.appendChild(el);
    this.duelsIn.set(m.id, d);
    d.t = setTimeout(() => this.duelGone({ id: m.id }), ms);
    Sfx.play('go', 0.6);
    if (this.card) this.renderCard();
  },
  duelAnswer(id, ok) {
    if (!this.duelsIn.has(id)) return;
    // (accepting from the range or while watching a match is fine: the match takes you from there)
    if (ok && (Match.vote || Net.match)) return;
    Net.send({ t: 'dueln', id, ok: ok ? 1 : 0 });
    Sfx.play('click', 0.7);
    this.duelGone({ id });
  },
  /** a challenge to you is gone (answered, taken back, timed out) */
  duelGone(m) {
    const d = this.duelsIn.get(m.id);
    if (!d) return;
    this.duelsIn.delete(m.id);
    clearTimeout(d.t);
    d.el.classList.add('out');
    setTimeout(() => d.el.remove(), 160);
    if (this.card) this.renderCard();
  },
  /** someone left the server: their challenges go */
  duelLeft(id) {
    this.duelGone({ id });
    if (this.duelTo && this.duelTo.id === id) { this.duelTo = null; if (this.card) this.renderCard(); }
  },
  /** a match started, or the connection went: every challenge is over */
  duelClear() {
    for (const id of [...this.duelsIn.keys()]) this.duelGone({ id });
    this.duelTo = null;
  },

  // ---------------------------------------------------------------- spectating someone in the lobby
  /* (no longer offered: the card's Spectate is for someone in a match now (spectate.js); this is
     what's left of watching someone in the lobby, which an Esc or a move still ends) */
  stopWatch() {
    if (!PlayerCtl.watchA) return;
    PlayerCtl.watchA = null;
    UI.spectating(null);
    if (this.card) this.renderCard();
  },
  /** every frame in the lobby (PlayerCtl.update): the one you watch left the lobby, or you moved */
  watchCheck(moved) {
    const a = PlayerCtl.watchA;
    if (!a) return;
    if (moved || G.state !== 'lobby' || !G.agents.includes(a) || a.netHidden || G.uiOpen) this.stopWatch();
  },

  // ---------------------------------------------------------------- popups: their avatar, a gift
  openPop(html, cls) {
    G.uiOpen = 'soc';
    Input.unlock();
    this.popEl.innerHTML = `<div class="box panel sp-box ${cls || ''}">${html}</div>`;
    this.popEl.classList.remove('hidden');
    this.popEl.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
    const x = this.popEl.querySelector('[data-close]');
    if (x) x.onclick = () => this.closePop();
    Sfx.play('click', 0.6);
  },
  closePop() {
    this.popEl.classList.add('hidden');
    if (G.uiOpen === 'soc') G.uiOpen = null;
  },
  /** View Avatar: them standing, their colours, and the wraps on their weapons */
  openAvatar(c, p) {
    const colors = p ? p.colors : { skin: Settings.data.skin, shirt: Settings.data.shirt, pants: Settings.data.pants };
    const wraps = p ? p.wraps || {} : Progress.wearAll();
    const sw = (l, col) => `<div class="sp-sw"><i style="background:${escapeHtml(String(col || '#888'))}"></i><span>${l}</span></div>`;
    const wl = Object.keys(wraps).filter(k => WEAPON_DEFS[k]).map(k => {
      const pw = Wraps.parse(wraps[k]);
      return `<div class="sp-wr"><img src="${Progress.wrapIcon(k, wraps[k])}" alt=""><span>${escapeHtml(pw ? pw.w.name : '')}</span></div>`;
    }).join('');
    this.openPop(`<div class="row-between"><h2>${escapeHtml(c.name)}'s Avatar</h2><button class="btn dark" data-close>CLOSE</button></div>`
      + `<div class="sp-av"><img class="sp-body" src="${this.bodyShot(colors)}" alt=""><div class="sp-side">`
      + `<div class="sub">Colours</div>${sw('Skin', colors.skin)}${sw('Shirt', colors.shirt)}${sw('Pants', colors.pants)}`
      + `<div class="sub" style="margin-top:12px">Wraps on</div>${wl || '<div class="sp-none">None</div>'}</div></div>`, 'sp-avatar');
  },
  /** Send Gift (friends only): a wrap from the shop they don't have yet, paid with your cubes */
  async openGift(u) {
    this.gift = { u, own: null, wid: (WEAPONS_BY_SLOT[0][0] || {}).id };
    this.openPop(`<div class="row-between"><h2>Send ${escapeHtml(u)} a Gift</h2><button class="btn dark" data-close>CLOSE</button></div><div class="sp-gift"><div class="sub">Loading…</div></div>`, 'sp-giftbox');
    const r = await this.call('giftinfo', { name: u });
    if (!this.gift || this.gift.u !== u) return;
    if (!r.ok) { this.popEl.querySelector('.sp-gift').innerHTML = `<div class="sub">${escapeHtml(r.error || 'That didn\'t work.')}</div>`; return; }
    this.gift.own = new Set(r.own || []);
    this.renderGift();
  },
  renderGift() {
    const g = this.gift, box = this.popEl.querySelector('.sp-gift');
    if (!g || !box) return;
    const weps = Object.values(WEAPON_DEFS).filter(d => WRAPS.some(w => w.w === d.id && w.shop));
    const list = WRAPS.filter(w => w.w === g.wid && w.shop);
    box.innerHTML = `<div class="sp-tabs">${weps.map(d => `<button class="sp-tab${d.id === g.wid ? ' on' : ''}" data-w="${d.id}">${escapeHtml(d.name)}</button>`).join('')}</div>`
      + `<div class="sp-grid">${list.map((w, i) => {
        const has = g.own.has(w.id);
        return `<button class="sp-item${has ? ' has' : ''}" data-id="${w.id}" style="--i:${i}"${has ? ' disabled' : ''}><img src="${Progress.wrapIcon(w.w, w.look)}" alt="">`
          + `<span class="nm">${escapeHtml(w.name)}</span><span class="pr">${has ? 'They have it' : CUBE_ICON + w.price}</span></button>`;
      }).join('')}</div><div class="sp-foot">You have ${CUBE_ICON}<b>${Progress.cubes()}</b></div>`;
    box.querySelectorAll('.sp-tab').forEach(b => b.onclick = () => { g.wid = b.dataset.w; this.renderGift(); Sfx.play('click', 0.4); });
    box.querySelectorAll('.sp-item').forEach(b => b.onclick = () => this.giftAsk(WRAP_BY_ID[b.dataset.id]));
  },
  giftAsk(w) {
    const g = this.gift, box = this.popEl.querySelector('.sp-gift');
    if (!g || !w || !box) return;
    const short = w.price - Progress.cubes();
    box.innerHTML = `<div class="sp-ask"><img src="${Progress.wrapIcon(w.w, w.look, 'big')}" alt="">`
      + `<div class="sp-q">Send the <b>${escapeHtml(w.name)}</b> wrap (${escapeHtml(WEAPON_DEFS[w.w].name)}) to <b>${escapeHtml(g.u)}</b>?</div>`
      + (short > 0 ? `<div class="sp-short">You need ${short} more cubes.</div>` : '')
      + `<div class="sp-acts"><button class="btn dark" data-back>BACK</button><button class="btn" data-send${short > 0 ? ' disabled' : ''}>SEND ${CUBE_ICON}${w.price}</button></div></div>`;
    box.querySelector('[data-back]').onclick = () => this.renderGift();
    const send = box.querySelector('[data-send]');
    send.onclick = async () => {
      if (Progress.cubes() < w.price) return;
      send.disabled = true;
      const r = await this.call('gift', { name: g.u, item: w.id });
      if (!r.ok) { box.querySelector('.sp-q').innerHTML = escapeHtml(r.error || 'That didn\'t work.'); return; }
      Progress.spend(w.price); Settings.save(); Account.saveNow();          // (your cubes go once it's sent)
      g.own.add(w.id);
      this.closePop();
      Tasks.toast('Gift Sent', `<b>${escapeHtml(g.u)}</b> gets the <b>${escapeHtml(w.name)}</b> wrap.`, socIcon('gift'));
    };
  },

  // ---------------------------------------------------------------- the Servers list: private servers, friends
  /** the Servers list opened (UI.openServers): yours and the private servers you can join, and your
      friends online; the public servers come under them (UI.renderServers) */
  async loadServers() {
    if (!this.on) { this.psData = null; this.renderServers(); return; }
    const [ps] = await Promise.all([this.call('ps'), this.refresh()]);
    this.psData = ps.ok ? ps : null;
    this.renderServers();
  },
  renderServers() {
    const el = $('sv-social');
    if (!el || G.uiOpen !== 'servers') return;
    // (the name keeps its room and is cut short with … if it must be; the grey text beside it wraps
    // instead: they ran into each other, their screenshot 2026-12-10)
    const row = (cls, name, sub, right) => {
      const m = /^(<svg\b[\s\S]*?<\/svg>|<img\b[^>]*>)?([\s\S]*)$/.exec(name);       // (its icon, then the words)
      return `<div class="sv-row ${cls}"><span class="sv-n">${m[1] || ''}<span class="sv-t">${m[2]}</span></span><span class="sv-c">${sub}</span>${right}</div>`;
    };
    const btn = (attrs, label, cls) => `<button class="btn sm ${cls || ''}" ${attrs}>${label}</button>`;
    let h = '<div class="sv-h">Private Servers</div>';
    if (Net.ps) h += row('here ps', socSvg('lock') + escapeHtml(Net.ps.name), Net.ps.mine ? 'Your private server' : escapeHtml(Net.ps.owner) + '\'s private server', btn('data-ps="leave"', 'LEAVE', 'dark'));
    if (!this.on) h += `<div class="sv-note">${Account.server ? 'Log in to have your own private server (free) and join your friends\' ones.' : 'This server doesn\'t keep accounts.'}</div>`;
    else if (!this.psData) h += '<div class="sv-note">Loading…</div>';
    else {
      const mine = this.psData.mine, me = Account.user.name;
      if (!mine) h += row('ps', socSvg('lock') + 'Your private server', 'Free · only who you choose', btn('data-ps="make"', 'CREATE'));
      else if (!(Net.ps && Net.ps.mine)) h += row('ps', socSvg('lock') + escapeHtml(mine.name), mine.on ? `${mine.n ? mine.n + '/' + Net.max + ' players' : 'Nobody in it'} · yours` : 'Closed (Allow Joining is off)',
        btn('data-cfg', socSvg('gear'), 'dark ic') + (mine.on ? btn(`data-ps="own" data-own="${escapeHtml(me)}"`, 'JOIN') : ''));
      else h += row('ps', socSvg('lock') + 'Configure', 'Name, who can join, the link', btn('data-cfg', socSvg('gear') + ' SETTINGS', 'dark'));
      for (const s of this.psData.can) {
        if (Net.ps && Net.ps.owner.toLowerCase() === s.owner.toLowerCase()) continue;
        h += row('ps', socSvg('lock') + escapeHtml(s.name), `${escapeHtml(s.odn || s.owner)}'s · ${s.n ? s.n + '/' + Net.max + ' players' : 'Nobody in it'}`, btn(`data-ps="own" data-own="${escapeHtml(s.owner)}"`, 'JOIN'));
      }
    }
    const on = this.data ? this.data.f.filter(f => f.on && f.on.r) : [];
    if (on.length) {
      h += `<div class="sv-h">Friends Online · ${on.length}</div>`;
      for (const f of on) {
        const here = f.on.r === Net.room, st = f.on.st === 'match' ? 'in a match' : f.on.st === 'spec' ? 'watching a match' : f.on.st === 'range' ? 'in the range' : 'in the lobby';
        const where = (f.on.ps ? 'a private server' : 'server ' + f.on.r) + ' · ' + st;
        h += row('fr' + (here ? ' here' : ''), `<img src="${UI.headshot({ colors: f.c })}" alt="">${escapeHtml(f.dn || f.n)}`, where,
          here ? '<span class="sv-here">HERE</span>' : btn(`data-fj="${escapeHtml(f.n)}"`, 'JOIN'));
      }
    }
    h += '<div class="sv-h">Public Servers</div>';
    if (el.innerHTML === h) return;
    el.innerHTML = h;
    el.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
    el.querySelectorAll('[data-fj]').forEach(b => b.onclick = () => { Net.joinFriend(b.dataset.fj); UI.closeServers(); });
    el.querySelectorAll('[data-ps="own"]').forEach(b => b.onclick = () => { Net.joinPs({ own: b.dataset.own }); UI.closeServers(); });
    el.querySelectorAll('[data-ps="leave"]').forEach(b => b.onclick = () => { Net.leavePs(); UI.closeServers(); });
    el.querySelectorAll('[data-cfg]').forEach(b => b.onclick = () => window.open('/private-server', '_blank'));
    el.querySelectorAll('[data-ps="make"]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const r = await this.call('psmake', {});
      if (!r.ok) { Chat.system(r.error || 'That didn\'t work.'); b.disabled = false; return; }
      this.psData = r; this.renderServers();
      Tasks.toast('Private Server', 'Yours is ready: join it, or set who can join (the gear) on the website.', socIcon('lock'));
    });
  }
};
