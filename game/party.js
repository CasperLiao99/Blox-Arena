/* =====================================================================
   party.js — parties (their ask and video, 2026-12-16, Rivals' layout in our
   style). By PLAY: your party's pictures and a + that opens the Party screen.
   On it: Your Party on the left (five places, you first; the leader has a
   crown; the leader can take someone out or hand the party on), and the
   people you can invite on the right, with a Search box and three tabs: All,
   Friends and Lobby (this server). Someone in the game has 1v1 (a challenge)
   and a green Invite, sent at once (a friend in another server: saying yes
   brings them over). A friend who isn't in the game has a blue Invite: it
   asks first ("Invite X?", Roblox's box for that) and the invite goes to
   them on the website (their call, 2026-12-17: server.js partyWebInvite,
   site.js), JOIN there brings them into your server and party. Sent: a grey
   tick. An invite to you shows at the top with Accept, Decline, its time.
   Only the leader searches (PLAY): the whole party goes into the queue and
   plays on one side (server.js mmForm). Offline the lobby's people can be
   invited too: they mostly say yes, and play on your side (Lobby.launchBots).
   ===================================================================== */
'use strict';

const PARTY_MAX = 5, PARTY_INV_S = 30, PARTY_WEB_S = 600;     // (an invite on the website lasts 10 minutes: server.js WEB_INV_MS)
const PT_ICONS = {
  party: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm8 0a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 19c0-3 2.7-5.5 6-5.5s6 2.5 6 5.5zm12.6 0c-.1-1.9-.9-3.6-2.2-4.9.9-.4 2-.6 3.1-.6 3.1 0 5.5 2.3 5.5 5.5z',
  crown: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5zM5 19.5h14V22H5z',
  plus: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
  tick: 'M9.5 16.2 4.8 11.5l-1.6 1.6 6.3 6.3L21 7.9l-1.6-1.6z',
  x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  out: 'M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2.5h8.5v-13H10zM8 7.5l1.8 1.8-1.5 1.5H15v2.4H8.3l1.5 1.5L8 16.5 3.5 12z'
};
const ptSvg = (k, cls) => `<svg class="${cls || 'pti'}" viewBox="0 0 24 24"><path d="${PT_ICONS[k]}"/></svg>`;

const Party = {
  st: null,             // the party: { lead: a key, m: [card] } (null: you're in none). Keys: a player's server ID; offline 'me' / 'npc:' + name
  sent: new Map(),      // your invites out: key -> until (performance.now)
  ins: new Map(),       // invites to you: their ID -> { el, t }
  tab: 'all', q: '', el: null, ask: null,

  meKey() { return Net.online ? Net.id : 'me'; },
  isLead() { return !this.st || this.st.lead === this.meKey(); },
  has(key) { return !!this.st && this.st.m.some(c => c.key === key); },
  /** your own card */
  meCard() {
    return { key: this.meKey(), name: Account.user ? Account.shownName() : G.player.name, u: Account.user ? Account.user.name : null, dev: NET_DEV,
      lv: Progress.level().lv, colors: Avatar.of(Settings.data) };
  },
  /** a card from an online player (Net.players) or a lobby agent */
  cardOf(p) {
    if (p.agent !== undefined || p.u !== undefined) return { key: p.id, name: p.name, u: p.u || null, dev: p.dev || 'pc', lv: p.lv || 1, colors: p.colors, m: !!p.m };
    const pr = Progress.botProfile(p.name);
    return { key: 'npc:' + p.name, name: p.name, u: pr.user, dev: pr.dev, lv: pr.level, colors: p.colors, a: p };
  },

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'partyscr'; el.className = 'hidden';
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-pt]');
      if (b && el.contains(b)) this.act(b.dataset.pt, b);
    });
    el.addEventListener('input', e => { if (e.target.classList.contains('pt-q')) { this.q = e.target.value.trim().toLowerCase(); this.renderGrid(); } });
    el.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); });
    el.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && b !== this.hov) { this.hov = b; Sfx.play('hover', 0.3); } });
    this.renderBar();
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || G.uiOpen !== 'party') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (this.ask) this.closeAsk(); else this.close();
    }, true);
  },

  // ---------------------------------------------------------------- by PLAY: the party's pictures and the +
  barHtml() { return '<div class="mb-pt" id="mb-pt"></div>'; },
  renderBar() {
    const el = $('mb-pt');
    if (!el) return;
    // (offline: someone of the lobby's who went, out of it)
    if (this.st && !Net.online) { this.st.m = this.st.m.filter(c => !c.a || G.agents.includes(c.a)); if (this.st.m.length < 2) this.st = null; }
    const list = this.st ? this.st.m : [this.meCard()];
    this.barKey = this.keyOf(list);
    // (someone coming or going: only they pop in or out, core.js redraw)
    redraw(el, list.map(c => `<img class="mb-pth${this.st && c.key === this.st.lead ? ' lead' : ''}" data-key="${escapeHtml(String(c.key))}" src="${UI.headshot({ colors: c.colors })}" alt="" title="${escapeHtml(c.name)}">`).join('')
      + `<button class="mb-ptp" data-key="plus" title="Party">${ptSvg('plus')}</button>`);
    el.querySelector('.mb-ptp').onclick = () => this.open();
    el.querySelectorAll('.mb-pth').forEach(i => i.onclick = () => this.open());
  },

  keyOf(list) { return (this.st ? this.st.lead : '') + '|' + list.map(c => c.key + ':' + (c.colors ? [c.colors.skin, c.colors.shirt, c.colors.pants].join() : '')).join(';'); },
  /** each frame: once a second, the pictures by PLAY again if anything in them changed (your look, say) */
  update() {
    const t = performance.now();
    if (t - (this.barT || 0) < 1000) return;
    this.barT = t;
    if (this.keyOf(this.st ? this.st.m : [this.meCard()]) !== this.barKey || (this.st && !Net.online && this.st.m.some(c => c.a && !G.agents.includes(c.a)))) this.renderBar();
  },

  // ---------------------------------------------------------------- the Party screen
  open() {
    if (G.state !== 'lobby' || G.uiOpen || Menus.onPad()) return;
    G.uiOpen = 'party';
    Input.unlock();
    if (Net.online && Social.on) Social.refresh().then(() => { if (G.uiOpen === 'party') this.renderGrid(); });     // (who of your friends is on now)
    this.render();
    clearTimeout(this.el._t);
    this.el.classList.remove('hidden', 'out', 'in');
    void this.el.offsetWidth; this.el.classList.add('in');
    Sfx.play('click', 0.6);
  },
  close(quiet) {
    if (G.uiOpen !== 'party') return;
    G.uiOpen = null;
    this.closeAsk(true);
    const el = this.el;
    el.classList.remove('in'); el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 170);
    if (!quiet) Sfx.play('click', 0.5);
  },
  render() {
    const tabs = [['all', 'All'], ['friends', 'Friends'], ['lobby', 'Lobby']].map(([k, n]) => `<button class="pt-tab${this.tab === k ? ' on' : ''}" data-pt="tab" data-k="${k}">${n}</button>`).join('');
    this.el.innerHTML = '<div class="pt-bg" data-pt="close"></div><div class="pt-wrap">'
      + '<div class="pt-left"><div class="pt-h">Your Party</div><div class="pt-slots"></div></div>'
      + `<div class="pt-right"><div class="pt-top"><input class="pt-q" placeholder="Search" maxlength="20" value="${escapeHtml(this.q)}"><div class="pt-tabs">${tabs}</div>`
      + `<button class="pt-x" data-pt="close" title="Close (Esc)">${ptSvg('x')}</button></div><div class="pt-grid"></div></div></div>`;
    this.renderSlots(); this.renderGrid();
  },
  renderSlots() {
    const box = this.el.querySelector('.pt-slots');
    if (!box) return;
    const list = this.st ? this.st.m : [this.meCard()], me = this.meKey(), lead = this.isLead();
    let html = '';
    for (let i = 0; i < PARTY_MAX; i++) {
      const c = list[i];
      if (!c) { html += `<div class="pt-slot" data-key="e${i}"></div>`; continue; }
      const isLead = this.st ? c.key === this.st.lead : c.key === me;
      const ctl = this.st && lead && c.key !== me
        ? `<div class="pt-sctl"><button class="pt-sb" data-pt="lead" data-k="${c.key}" title="Make leader">${ptSvg('crown')}</button><button class="pt-sb no" data-pt="kick" data-k="${c.key}" title="Remove from party">${ptSvg('x')}</button></div>` : '';
      html += `<div class="pt-slot on" data-key="m${escapeHtml(String(c.key))}" style="--i:${i}"><img src="${UI.headshot({ colors: c.colors })}" alt=""><div class="pt-in"><div class="pt-nm"><b>${escapeHtml(c.name)}</b>${socSvg(c.dev || 'pc', 'dv')}`
        + `${isLead ? ptSvg('crown', 'pti crown') : ''}</div>${c.u ? `<div class="pt-u">@${escapeHtml(c.u)}</div>` : ''}</div>${ctl}</div>`;
    }
    if (this.st) html += `<button class="pt-leave" data-key="leave" data-pt="leave">${ptSvg('out')}Leave Party</button>`;
    redraw(box, html);           // (core.js: who was there already doesn't come in again)
  },
  /** who you can invite, as the tab and the search say */
  people() {
    const out = [], seen = new Set(), q = this.q;
    const add = (c, where) => { if (seen.has(c.key) || c.key === this.meKey()) return; seen.add(c.key); c.where = where; out.push(c); };
    const lobby = () => {
      if (Net.online) { for (const p of Net.players.values()) if (!(p.u && Social.isBlocked(p.u))) add(this.cardOf(p), 'here'); }
      else for (const a of G.agents) if (a.kind === 'npc' && a.alive) add(this.cardOf(a), 'here');
    };
    // (your friends: in this server, in another (in the game: away), or not in the game at all (web: the website's invite), in that order)
    const friends = () => {
      const list = (Net.online && Social.on && Social.data && Social.data.f) || [], web = [];
      for (const f of list) {
        const here = f.on && [...Net.players.values()].find(p => p.u && p.u.toLowerCase() === String(f.n).toLowerCase());
        if (here) add(this.cardOf(here), 'here');
        else if (f.on) add({ key: 'u:' + String(f.n).toLowerCase(), name: f.dn || f.n, u: f.n, dev: 'pc', lv: f.lv || 1, colors: f.c, friend: 1, m: f.on.st === 'match' }, 'away');
        else web.push(f);
      }
      for (const f of web) add({ key: 'w:' + String(f.n).toLowerCase(), name: f.dn || f.n, u: f.n, dev: null, lv: f.lv || 1, colors: f.c, friend: 1 }, 'web');
    };
    if (this.tab !== 'friends') lobby();
    if (this.tab !== 'lobby') friends();
    return out.filter(c => !q || c.name.toLowerCase().includes(q) || (c.u && c.u.toLowerCase().includes(q)));
  },
  renderGrid() {
    const box = this.el.querySelector('.pt-grid');
    if (!box) return;
    const list = this.people(), now = performance.now(), lead = this.isLead(), full = this.st && this.st.m.length >= PARTY_MAX;
    if (!list.length) {
      const why = this.q ? 'Nobody by that name.' : this.tab === 'friends' ? (Net.online ? (Social.on ? 'None of your friends are on.' : 'Log in to see your friends.') : 'Play online to see your friends.') : 'Nobody else is here.';
      redraw(box, `<div class="pt-none" data-key="none">${why}</div>`);
      this.cards = [];
      return;
    }
    // (drawn again after a click, the search, someone coming or going: the cards already there stay as they are)
    redraw(box, list.map((c, i) => {
      let btns = '';
      if (this.has(c.key)) btns = '<span class="pt-tag">In your party</span>';
      else if (c.m) btns = '<span class="pt-tag">In a match</span>';
      else {
        const sent = (this.sent.get(c.key) || 0) > now;
        const duel = c.where === 'here' && (Net.online || c.a) ? `<button class="pt-b duel" data-pt="duel" data-k="${c.key}">1v1</button>` : '';
        const inv = sent ? `<button class="pt-b sent" disabled title="Invite sent">${ptSvg('tick')}</button>`
          : `<button class="pt-b inv${c.where === 'web' ? ' web' : ''}" data-pt="inv" data-k="${c.key}"${!lead || full ? ' disabled' : ''} title="${!lead ? 'Only your party\'s leader invites' : full ? 'Your party is full'
            : c.where === 'web' ? 'Not in the game: the invite goes to them on the website' : c.where === 'away' ? 'Invite them over to your server and party' : 'Invite to your party'}">Invite</button>`;
        btns = duel + inv;
      }
      // (no device: not in the game)
      return `<div class="pt-card" data-key="${escapeHtml(String(c.key))}" style="--i:${Math.min(i, 12)}"><img src="${UI.headshot({ colors: c.colors })}" alt=""><div class="pt-in"><div class="pt-nm"><b>${escapeHtml(c.name)}</b>${c.dev ? socSvg(c.dev, 'dv') : ''}</div>`
        + `${c.u ? `<div class="pt-u">@${escapeHtml(c.u)}</div>` : ''}</div><div class="pt-bs">${btns}</div></div>`;
    }).join(''));
    this.cards = list;
  },
  find(key) { return (this.cards || []).find(c => String(c.key) === String(key)); },
  act(k, b) {
    if (k === 'close') { this.close(); return; }
    // (only the list changes: the screen isn't drawn again)
    if (k === 'tab') {
      if (this.tab === b.dataset.k) return;
      this.tab = b.dataset.k;
      this.el.querySelectorAll('.pt-tab').forEach(t => t.classList.toggle('on', t.dataset.k === this.tab));
      this.renderGrid(); Sfx.play('click', 0.45); return;
    }
    const key = b.dataset.k, c = this.find(key);
    // (in the game: sent at once. Not in it: Roblox's box first, for the website's invite)
    if (k === 'inv' && c) { if (c.where === 'web') this.openAsk(c); else this.invite(c); return; }
    if (k === 'duel' && c) {
      if (c.a) { this.close(true); Profile.duelBot(c.a); return; }
      const p = Net.players.get(+c.key);
      if (p) { Social.duelSend(p); this.close(true); }
      return;
    }
    if (k === 'askno') { this.closeAsk(); return; }
    if (k === 'askok') { const t = this.ask && this.ask.c; this.closeAsk(true); if (t) this.invite(t); return; }
    if (k === 'leave') { this.leave(); return; }
    const mk = this.st && this.st.m.find(m => String(m.key) === String(key));
    if (k === 'kick' && mk) { if (Net.online) Net.send({ t: 'pkick', id: mk.key }); else this.dropBot(mk.key, 'kick'); Sfx.play('click', 0.5); return; }
    if (k === 'lead' && mk) { if (Net.online) Net.send({ t: 'plead', id: mk.key }); Sfx.play('click', 0.5); return; }
  },
  /** "Invite X?" with their picture, Cancel / Invite: a friend who isn't in the game (the invite goes to the website) */
  openAsk(c) {
    this.closeAsk(true);
    const box = document.createElement('div');
    box.className = 'pt-ask';
    box.innerHTML = `<div class="pt-askbox"><div class="pt-askt">Invite ${escapeHtml(c.name)}?</div><img src="${c.colors ? Social.bodyShot(c.colors) : UI.headshot({ colors: c.colors })}" alt="">`
      + '<div class="pt-asks">Invite to your party!</div>'
      + '<div class="pt-askb"><button class="pt-ab" data-pt="askno">Cancel</button><button class="pt-ab go" data-pt="askok">Invite</button></div></div>';
    box.addEventListener('click', e => { if (e.target === box) this.closeAsk(); });
    this.el.appendChild(box);
    this.ask = { c, box };
    Sfx.play('click', 0.55);
  },
  closeAsk(quiet) {
    if (!this.ask) return;
    const box = this.ask.box;
    this.ask = null;
    box.classList.add('out');
    setTimeout(() => box.remove(), 150);
    if (!quiet) Sfx.play('click', 0.45);
  },

  // ---------------------------------------------------------------- inviting, answering, leaving
  invite(c) {
    if (!this.isLead()) { UI.toast('Only your party\'s leader can invite.'); return; }
    if (this.st && this.st.m.length >= PARTY_MAX) { UI.toast('Your party is full.'); return; }
    this.sent.set(c.key, performance.now() + (c.where === 'web' ? PARTY_WEB_S : PARTY_INV_S) * 1000);
    if (Net.online) Net.send(c.where === 'web' ? { t: 'pinv', w: c.u } : c.where === 'away' ? { t: 'pinv', u: c.u } : { t: 'pinv', id: +c.key });
    else this.botInvite(c);
    this.renderGrid();
    Sfx.play('equip', 0.5);
  },
  /** the server about your invite: sent, web (sent to the website), no, late, full, in, lead, blocked, gone, room, busy */
  onSays(m) {
    const p = Net.players.get(m.id), f = m.u && Social.data && (Social.data.f || []).find(x => String(x.n).toLowerCase() === String(m.u).toLowerCase());
    const name = p ? p.name : f ? f.dn || f.n : (m.u || 'They');
    if (m.st === 'sent') { Tasks.toast('Party Invite Sent', `Waiting for <b>${escapeHtml(name)}</b> to answer…`, `<div class="soc-ic">${ptSvg('party', 'si')}</div>`); }
    else if (m.st === 'web') { Tasks.toast('Party Invite Sent', `<b>${escapeHtml(name)}</b> isn't in the game: they'll see it on the website.`, `<div class="soc-ic">${ptSvg('party', 'si')}</div>`); }
    else {
      this.sent.delete(m.id); if (m.u) { this.sent.delete('u:' + String(m.u).toLowerCase()); this.sent.delete('w:' + String(m.u).toLowerCase()); }
      const say = { no: `${name} declined your party invite.`, late: `${name} didn't answer your party invite.`, full: 'Your party is full.', in: `${name} is already in your party.`,
        lead: 'Only your party\'s leader can invite.', blocked: `You can't invite ${name}.`, gone: `${name} isn't online.`, room: `${name} couldn't join: your server is full.`, busy: `${name} is in a match.` }[m.st];
      if (say) UI.toast(say);
    }
    if (G.uiOpen === 'party') this.renderGrid();
  },
  /** someone invited you: a box at the top with Accept and Decline, and how long you have */
  onInvite(m) {
    const id = +m.id;
    if (!id || (m.u && Social.isBlocked(m.u))) { Net.send({ t: 'pans', id, ok: 0 }); return; }
    this.inGone(id);
    const ms = clamp(+m.ms || PARTY_INV_S * 1000, 1000, 60000), el = document.createElement('div');
    el.className = 'dl pt-dl';
    el.innerHTML = `<img src="${UI.headshot({ colors: m.colors })}" alt=""><div class="dl-t"><div class="dl-n">${ptSvg('party', 'pci')}<span><b>${escapeHtml(String(m.name || 'Someone'))}</b> invited you to `
      + `${(m.n | 0) > 1 ? 'their party' : 'a party'}${m.other ? ' (in another server)' : ''}!</span></div><div class="dl-bar"><i style="animation-duration:${ms}ms"></i></div></div>`
      + '<button class="btn sm" data-ok>ACCEPT</button><button class="btn sm no" data-no>DECLINE</button>';
    el.querySelector('[data-ok]').onclick = () => this.answer(id, true);
    el.querySelector('[data-no]').onclick = () => this.answer(id, false);
    el.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
    Social.duelEl.appendChild(el);
    this.ins.set(id, { el, t: setTimeout(() => this.inGone(id), ms) });
    Sfx.play('go', 0.6);
  },
  answer(id, ok) {
    if (!this.ins.has(id)) return;
    if (ok && (Match.vote || Net.match)) { UI.toast('Not in a match.'); return; }
    Net.send({ t: 'pans', id, ok: ok ? 1 : 0 });
    Sfx.play('click', 0.7);
    this.inGone(id);
  },
  inGone(id) {
    const d = this.ins.get(id);
    if (!d) return;
    this.ins.delete(id);
    clearTimeout(d.t);
    d.el.classList.add('out');
    setTimeout(() => d.el.remove(), 160);
  },
  /** your answer came too late, or the party can't take you */
  onGone(m) {
    this.inGone(+m.id);
    const say = { late: 'That invite ran out.', full: 'That party is full.', room: 'Their server is full.', busy: 'Not while you\'re in a match.', gone: 'That party is gone.' }[m.st];
    if (say) UI.toast(say);
  },
  /** the server: your party now (lead 0: you're in none; why: left, kicked, empty, gone, moved) */
  onParty(m) {
    const was = this.st;
    if (!m.lead) {
      this.st = null;
      if (was && m.why === 'kicked') UI.toast('You were removed from the party.');
      else if (was && m.why === 'empty') { for (const c of was.m) if (c.key !== this.meKey()) Chat.system(`${c.name} left the party.`); UI.toast('Your party ended.'); }
    } else {
      const list = Array.isArray(m.m) ? m.m : [];
      this.st = { lead: +m.lead, m: list.map(o => ({ key: +o.id, name: String(o.name || ''), u: o.u || null, dev: o.dev || 'pc', lv: o.lv | 0 || 1, colors: o.colors })) };
      // (someone new: a word in the chat)
      if (was) {
        for (const c of this.st.m) if (!was.m.some(o => o.key === c.key)) Chat.system(`${c.name} joined the party.`);
        for (const c of was.m) if (!this.st.m.some(o => o.key === c.key)) Chat.system(`${c.name} left the party.`);
        if (was.lead !== this.st.lead) { const l = this.st.m.find(c => c.key === this.st.lead); if (l) Chat.system(this.isLead() ? 'You lead the party now.' : `${l.name} leads the party now.`); }
      }
      if (!was) Chat.system('You\'re in a party. ' + (this.isLead() ? 'You lead it: PLAY searches for all of you.' : 'Its leader searches for all of you.'));
      for (const c of this.st.m) this.sent.delete(c.key);
    }
    this.renderBar();
    if (G.uiOpen === 'party') { this.renderSlots(); this.renderGrid(); }
  },
  leave() {
    if (!this.st) return;
    if (Net.online) Net.send({ t: 'pleave' });
    else { this.st = null; this.renderBar(); if (G.uiOpen === 'party') { this.renderSlots(); this.renderGrid(); } }
    Sfx.play('click', 0.6);
  },
  /** off the server (connection lost, or offline now): no party */
  clear() {
    this.st = null; this.sent.clear();
    for (const id of [...this.ins.keys()]) this.inGone(id);
    this.renderBar();
  },

  // ---------------------------------------------------------------- offline: the lobby's people
  botInvite(c) {
    const a = c.a;
    setTimeout(() => {
      if (Net.online || !G.agents.includes(a)) return;
      this.sent.delete(c.key);
      if (Math.random() < 0.8 && (!this.st || this.st.m.length < PARTY_MAX)) {
        if (!this.st) this.st = { lead: 'me', m: [this.meCard()] };
        this.st.m.push(this.cardOf(a));
        Chat.say(a, pick(['sure!', 'lets go', 'ok', 'yes', 'im in']));
        Chat.system(`${a.name} joined the party.`);
      } else UI.toast(`${a.name} declined your party invite.`);
      this.renderBar();
      if (G.uiOpen === 'party') { this.renderSlots(); this.renderGrid(); }
    }, rand(900, 2400));
  },
  dropBot(key) {
    if (!this.st) return;
    this.st.m = this.st.m.filter(c => c.key !== key);
    if (this.st.m.length < 2) this.st = null;
    this.renderBar();
    if (G.uiOpen === 'party') { this.renderSlots(); this.renderGrid(); }
  },
  /** offline: your party's people, for your side of a match ({ name, skin, shirt, pants }, as botEntry's) */
  offlineSide(n) {
    this.renderBar();
    if (Net.online || !this.st) return [];
    return this.st.m.filter(c => c.key !== 'me').slice(0, Math.max(0, n)).map(c => ({ name: c.name, skin: c.colors.skin, shirt: c.colors.shirt, pants: c.colors.pants }));
  }
};
