/* =====================================================================
   admin.js — the Owner's and admins' tools in the game (their ask,
   2026-12-13; who's who: server.js roleOf). The account with User ID 1 is
   the Owner, who makes other accounts admins (the player card's Make
   Admin, social.js). An admin's player card has Kick (orange) and Ban
   (red): each opens a box in the middle of the screen with the reason
   to fill in (they see it), and for a ban how long it lasts (years down
   to seconds; every box at 0: for good), Cancel and Kick / Ban under
   it, and an X at its top right. A click anywhere off the box, or Esc,
   closes it. The shield on the top bar (admins only) opens the Bans
   list: every ban on now (who, who by, why, from when until when), with
   Change (a new length, counted from when it started, and reason) and
   Unban; and the latest ones that are over. The website has the same on
   a profile, and its own Bans page (site.js).
   ===================================================================== */
'use strict';

/** a ban's length boxes, years down to seconds (a year: 365 days, a month: 30), and the most each takes */
const BAN_UNITS = [
  { k: 'y', n: 'Years', s: 31536000, max: 100 }, { k: 'mo', n: 'Months', s: 2592000, max: 1200 }, { k: 'w', n: 'Weeks', s: 604800, max: 5200 },
  { k: 'd', n: 'Days', s: 86400, max: 36500 }, { k: 'h', n: 'Hours', s: 3600, max: 99999 }, { k: 'm', n: 'Minutes', s: 60, max: 99999 },
  { k: 's', n: 'Seconds', s: 1, max: 99999 }];
const BAN_MAX_S = 100 * 31536000;            // (the longest a ban can be: server.js MAX_BAN_S)
const ADM_ICONS = {
  shield: 'M12 2 4 5.2V11c0 5 3.4 9.5 8 11 4.6-1.5 8-6 8-11V5.2z',
  x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z'
};
const admSvg = k => `<svg viewBox="0 0 24 24"><path d="${ADM_ICONS[k]}"/></svg>`;
/** a length (seconds) in words: its two biggest parts ("1 week, 2 days") */
function banWords(sec) {
  const out = [];
  for (const u of BAN_UNITS) {
    const n = Math.floor(sec / u.s);
    sec -= n * u.s;
    if (n > 0) out.push(`${n.toLocaleString()} ${(n === 1 ? u.n.slice(0, -1) : u.n).toLowerCase()}`);
  }
  return out.slice(0, 2).join(', ') || '0 seconds';
}
/** a time and date, in your own way of writing them */
const banWhen = ms => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const Admin = {
  pop: null,              // the overlay (#admpop)
  view: null,             // what's open: { kind: 'kick' | 'ban' | 'edit' | 'list', t: who it's for { pid, u, dn }, b: the ban (edit) }
  list: null,             // the Bans list as the server last said it: { on, past, now }
  tab: 'on',              // its tab: 'on' (on now) or 'past' (over)

  init() {
    const pop = this.pop = document.createElement('div');
    pop.id = 'admpop'; pop.className = 'ov hidden';
    document.body.appendChild(pop);
    // a click anywhere off the box closes it (pressed and let go off it: a drag out of the reason box doesn't)
    pop.addEventListener('mousedown', e => { this.downOff = e.target === pop; });
    pop.addEventListener('click', e => { if (e.target === pop && this.downOff) this.back(true); this.downOff = false; });
    // Esc: this box before anything else (the card under it stays)
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || G.uiOpen !== 'adm') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.back();
    }, true);
    // (typing in it is for it only: not the game's keys, nor the chat's)
    pop.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); });
    pop.addEventListener('keyup', e => e.stopPropagation());
    $('btn-admin').onclick = () => { if (this.view && this.view.kind === 'list') this.close(); else this.openBans(); };
    AdminTools.init();                             // (the bug by the gear: below)
    this.sync();
  },
  /** the top bar's shield: only for the Owner and admins, online */
  sync() {
    const on = Account.isAdmin() && Net.enabled;
    $('btn-admin').classList.toggle('hidden', !on);
    if (!on && this.view) this.close();
    if (AdminTools.el) AdminTools.sync();
  },

  // ---------------------------------------------------------------- the box
  show(html) {
    if (G.uiOpen && G.uiOpen !== 'adm' && G.uiOpen !== 'soc') return false;      // (a menu is open: not over it)
    if (G.uiOpen === 'soc') Social.closePop();
    G.uiOpen = 'adm';
    Input.unlock();
    if (Chat.isTyping()) Chat.blur();
    clearTimeout(this.hideT);
    this.pop.innerHTML = html;
    this.pop.classList.remove('hidden');
    this.pop.querySelectorAll('[data-x]').forEach(b => b.onclick = () => this.back());
    this.pop.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
    Sfx.play('click', 0.6);
    return true;
  },
  /** X, Cancel, Esc, a click off it: closes it (changing a ban: back to the list) */
  back(off) {
    if (this.view && this.view.kind === 'edit' && !off) { this.openBans(); return; }
    this.close();
  },
  close() {
    this.view = null;
    if (G.uiOpen === 'adm') G.uiOpen = null;
    const box = this.pop.querySelector('.adm-box');
    if (!box) { this.pop.classList.add('hidden'); return; }
    box.classList.add('closing');                  // (the pop, backwards: style.css .panel.closing)
    this.pop.classList.add('fading');
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => { this.pop.classList.add('hidden'); this.pop.classList.remove('fading'); this.pop.innerHTML = ''; }, 160);
  },
  err(text) { const e = this.pop.querySelector('.adm-err'); if (e) e.textContent = text || ''; },

  /** Kick: t = { pid: their id in this server, u: their username (null: a guest), dn: their name } */
  openKick(t) { this.openAsk('kick', t); },
  openBan(t) { this.openAsk('ban', t); },
  /** the Kick, Ban or Change box (b: the ban it changes) */
  openAsk(kind, t, b) {
    const ban = kind !== 'kick', edit = kind === 'edit', name = escapeHtml(t.dn || t.u || 'Guest');
    const title = kind === 'kick' ? `Kick ${name}` : edit ? `Change ${name}'s Ban` : `Ban ${name}`;
    const go = kind === 'kick' ? ['orange', 'KICK'] : edit ? ['blue', 'SAVE'] : ['red', 'BAN'];
    const len = !ban ? '' : `<div class="adm-l">${edit ? 'Ban length, from when it started' : 'Ban length'}</div><div class="adm-len">`
      + BAN_UNITS.map(u => `<label class="adm-u"><input type="text" inputmode="numeric" maxlength="5" value="0" data-u="${u.k}" spellcheck="false" autocomplete="off"><span>${u.n}</span></label>`).join('')
      + `</div><div class="adm-sum"></div>`;
    const ok = this.show(`<div class="adm-box panel${ban ? ' is-ban' : ''}" role="dialog" aria-modal="true" aria-label="${title}">`
      + `<button class="adm-x" data-x title="Close" aria-label="Close">${admSvg('x')}</button>`
      + `<h2>${title}</h2><div class="adm-who">${t.u ? '@' + escapeHtml(t.u) : 'Guest'}${edit ? ` · banned ${escapeHtml(banWhen(b.at))} by ${escapeHtml(b.byDn || b.by)}` : ''}</div>`
      + `<label class="adm-l" for="adm-why">Reason</label>`
      + `<textarea id="adm-why" maxlength="200" rows="3" placeholder="Why${kind === 'kick' ? ' kick them' : ' ban them'}? They'll see this."></textarea><div class="adm-n">0/200</div>`
      + len + `<div class="adm-err"></div>`
      + `<div class="adm-acts"><button class="btn dark" data-x>CANCEL</button><button class="btn ${go[0]}" data-go>${go[1]}</button></div></div>`);
    if (!ok) return;
    this.view = { kind, t, b: b || null };
    const box = this.pop.querySelector('.adm-box'), why = box.querySelector('#adm-why'), count = box.querySelector('.adm-n');
    const upd = () => { count.textContent = why.value.length + '/200'; };
    why.addEventListener('input', upd);
    if (edit) why.value = b.why || '';
    upd();
    if (ban) {
      const ins = [...box.querySelectorAll('.adm-u input')];
      if (edit && b.until) {           // (its length now, in the boxes: the biggest parts first)
        let left = Math.max(0, Math.round((b.until - b.at) / 1000));
        for (const u of BAN_UNITS) { const n = Math.floor(left / u.s); left -= n * u.s; ins.find(i => i.dataset.u === u.k).value = String(n); }
      }
      for (const i of ins) {
        i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); this.sumUp(); });
        i.addEventListener('focus', () => i.select());
        i.addEventListener('blur', () => { if (!i.value) i.value = '0'; });
        // (the mouse wheel over a box: one more, one less)
        i.addEventListener('wheel', e => { e.preventDefault(); i.value = String(Math.max(0, (+i.value || 0) + (e.deltaY < 0 ? 1 : -1))); this.sumUp(); }, { passive: false });
      }
      this.sumUp();
    }
    box.querySelector('[data-go]').onclick = () => this.go();
    why.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.go(); } });
    why.focus();
  },
  /** the ban's length from its boxes, in seconds (0: for good; null: more than a ban can be) */
  lenS() {
    let s = 0;
    for (const u of BAN_UNITS) {
      const i = this.pop.querySelector(`.adm-u input[data-u="${u.k}"]`);
      s += Math.min(u.max, Math.floor(+(i && i.value) || 0)) * u.s;
    }
    return s > BAN_MAX_S ? null : s;
  },
  /** under the boxes: how long that is, and when it ends (or: for good) */
  sumUp() {
    const el = this.pop.querySelector('.adm-sum'), v = this.view;
    if (!el) return;
    const s = this.lenS(), from = v && v.kind === 'edit' ? v.b.at : Date.now();
    el.classList.toggle('perm', s === 0);
    el.classList.toggle('bad', s === null);
    if (s === null) el.textContent = 'That\'s longer than a ban can be (100 years).';
    else if (s === 0) el.textContent = 'Permanent: with every box at 0, the ban is for good.';
    else if (from + s * 1000 <= Date.now()) el.textContent = `${banWords(s)}: that's over already, so saving ends the ban now.`;
    else el.textContent = `${banWords(s)} · ends ${banWhen(from + s * 1000)}`;
  },
  /** Kick / Ban / Save: the server does it (it says why not) */
  async go() {
    const v = this.view;
    if (!v || v.busy || v.kind === 'list') return;
    const btn = this.pop.querySelector('[data-go]'), why = this.pop.querySelector('#adm-why').value.trim();
    const dur = v.kind === 'kick' ? 0 : this.lenS();
    if (dur === null) { this.err('That\'s longer than a ban can be (100 years).'); return; }
    v.busy = true; btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = v.kind === 'kick' ? 'KICKING…' : v.kind === 'ban' ? 'BANNING…' : 'SAVING…';
    this.err('');
    const body = v.kind === 'edit' ? { id: v.b.id, dur, why } : Object.assign({ why }, v.kind === 'ban' ? { dur } : {}, v.t.pid ? { pid: v.t.pid } : { name: v.t.u });
    const r = await Social.call(v.kind === 'edit' ? 'banedit' : v.kind, body);
    v.busy = false;
    if (this.view !== v) return;
    if (!r.ok) { this.err(r.error || 'That didn\'t work.'); btn.disabled = false; btn.textContent = label; return; }
    const name = v.t.dn || v.t.u || 'Guest';
    if (v.kind === 'edit') { UI.toast(`${name}'s ban is changed.`); this.openBans(); return; }
    this.close();
    if (Social.card && Social.card.id === v.t.pid) Social.closeCard();
    const said = v.kind === 'kick' ? `You kicked ${name}.`
      : `You banned ${name} ${r.ban && r.ban.until ? 'until ' + banWhen(r.ban.until) : 'for good'}.`;
    UI.toast(said); Chat.system(said);
  },

  // ---------------------------------------------------------------- the Bans list
  async openBans(tab) {
    if (tab) this.tab = tab;
    const ok = this.show(`<div class="adm-box panel adm-list" role="dialog" aria-modal="true" aria-label="Bans">`
      + `<button class="adm-x" data-x title="Close" aria-label="Close">${admSvg('x')}</button>`
      + `<h2>Bans</h2><div class="adm-who">Every ban, who made it and why. Change a ban's length or reason, or lift it.</div>`
      + `<div class="sp-tabs adm-tabs"></div><div class="adm-rows"><div class="adm-none">Loading…</div></div></div>`);
    if (!ok) return;
    const v = this.view = { kind: 'list' };
    const r = await Social.call('bans');
    if (this.view !== v) return;
    if (!r.ok) { this.pop.querySelector('.adm-rows').innerHTML = `<div class="adm-none">${escapeHtml(r.error || 'That didn\'t work.')}</div>`; return; }
    this.list = r;
    this.renderBans();
  },
  renderBans() {
    const r = this.list, rows = this.pop.querySelector('.adm-rows'), tabs = this.pop.querySelector('.adm-tabs');
    if (!r || !rows) return;
    tabs.innerHTML = [['on', `On now (${r.on.length})`], ['past', `Over (${r.past.length})`]]
      .map(([k, l]) => `<button class="sp-tab${this.tab === k ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('');
    tabs.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { this.tab = b.dataset.tab; this.renderBans(); Sfx.play('click', 0.4); });
    const list = this.tab === 'on' ? r.on : r.past, now = Date.now();
    // (core.js redraw: a row that's still there stays as it is, only a new one comes in)
    redraw(rows, !list.length ? `<div class="adm-none" data-key="none">${this.tab === 'on' ? 'Nobody is banned.' : 'No bans are over yet.'}</div>`
      : list.map((b, i) => {
        const who = `<b>${escapeHtml(b.dn || b.n || 'Guest')}</b><span>${b.n ? '@' + escapeHtml(b.n) : 'Guest (by their device)'}</span>`;
        const end = b.off ? `Lifted by <b>${escapeHtml(b.off.byDn || b.off.by)}</b> · ${escapeHtml(banWhen(b.off.at))}`
          : !b.until ? '<span class="perm">For good</span>'
          : b.until > now ? `Until <b>${escapeHtml(banWhen(b.until))}</b> · ${escapeHtml(banWords(Math.ceil((b.until - now) / 60000) * 60))} left`
          : `Ended ${escapeHtml(banWhen(b.until))}`;
        const ed = b.ed ? `<div class="adm-rm">Changed by <b>${escapeHtml(b.ed.byDn || b.ed.by)}</b> · ${escapeHtml(banWhen(b.ed.at))}</div>` : '';
        return `<div class="adm-row" data-key="${this.tab}${b.id}" style="--i:${Math.min(i, 12)}"><div class="adm-rt"><div class="adm-rn">${who}</div>`
          + `<div class="adm-rw">${b.why ? 'Reason: ' + escapeHtml(b.why) : '<span class="adm-nr">No reason given</span>'}</div>`
          + `<div class="adm-rm">Banned by <b>${escapeHtml(b.byDn || b.by)}</b> · ${escapeHtml(banWhen(b.at))}</div><div class="adm-rm">${end}</div>${ed}</div>`
          + (b.live ? `<div class="adm-rb"><button class="btn blue" data-edit="${b.id}">CHANGE</button><button class="btn" data-unban="${b.id}">UNBAN</button></div>` : '')
          + `</div>`;
      }).join(''));
    rows.querySelectorAll('button').forEach(b => { b.onmouseenter = () => Sfx.play('hover', 0.5); });    // (a row kept by redraw has its own already: set, not added)
    rows.querySelectorAll('[data-edit]').forEach(btn => btn.onclick = () => {
      const b = r.on.find(x => x.id === +btn.dataset.edit);
      if (b) this.openAsk('edit', { u: b.n, dn: b.dn || b.n || 'Guest' }, b);
    });
    // Unban: a second click within 3 s does it
    rows.querySelectorAll('[data-unban]').forEach(btn => btn.onclick = async () => {
      if (!btn._armed) {
        btn._armed = true; btn.textContent = 'SURE?';
        setTimeout(() => { if (btn.isConnected && btn._armed && !btn.disabled) { btn._armed = false; btn.textContent = 'UNBAN'; } }, 3000);
        return;
      }
      btn.disabled = true;
      const b = r.on.find(x => x.id === +btn.dataset.unban), res = await Social.call('unban', { id: +btn.dataset.unban });
      if (!this.view || this.view.kind !== 'list') return;
      if (!res.ok) { UI.toast(res.error || 'That didn\'t work.'); btn.disabled = false; btn._armed = false; btn.textContent = 'UNBAN'; return; }
      UI.toast(`${b ? b.dn || b.n || 'Guest' : 'They'} can play again.`);
      // (the list fetched again, the panel as it is: only that row goes)
      const v = this.view, again = await Social.call('bans');
      if (this.view !== v) return;
      if (again.ok) { this.list = again; this.renderBans(); } else this.openBans();
    });
  }
};

/* ===== the admin tools (their ask, 2026-12-14, with two Rivals screenshots: its layout, not its look): a bug
   button by the gear, for the Owner and admins wherever they are in the game (not the website), opens a panel
   of what they can do to their own game, two to a row: a switch or a number (an arrow box and a slider), put
   into effect with its green tick; or a tick that does it at once. What's on is lit. Invincibility and OHKO
   are kept by the server online (server.js 'adm'), the rest by this game. Nothing works for anyone who isn't
   an admin (any more): get(). Hooked in: character.js (ammo, the reserve, Octo, Explosive Hands, speed,
   Invincibility, OHKO), projectiles.js (Explosive Hands), assist.js (Handicaps), net.js ('boom') */
const ADM_TOOLS = [
  { k: 'octo', n: 'Octo Mode', s: 'Fire this many of the weapon you hold at once', t: 'num', min: 1, max: 8, step: 1, d: 1 },
  { k: 'ammo', n: 'Infinite Ammo', s: 'No need to worry about ammo anymore', t: 'tog' },
  { k: 'reserve', n: 'Infinite Ammo Reserve', s: 'Reloads for days', t: 'tog' },
  { k: 'god', n: 'Invincibility', s: 'You can no longer die', t: 'tog', net: 1 },
  { k: 'ohko', n: 'OHKO', s: 'Every hit takes them down', t: 'tog', net: 1 },
  { k: 'boom', n: 'Explosive Hands', s: 'Everything blows up', t: 'tog' },
  { k: 'speed', n: 'Move Speed Boost', s: 'How much faster you run (%)', t: 'num', min: 0, max: 300, step: 10, d: 0 },
  { k: 'assist', n: 'Handicaps', s: 'Aim assist and auto shoot, as on a phone or a controller', t: 'tog' },
  { k: 'equip', n: 'Equip Weapon', s: 'Any weapon into a new slot after your utility', t: 'pick' },
  { k: 'clear', n: 'Delete Current Weapon', s: 'Off your hotbar; the next one comes out', t: 'act' },
  { k: 'leave', n: 'Leave Current Match', s: 'So you don\'t have to rejoin the server', t: 'act' }
];
const ADM_BUG = 'M9 4.2 7.6 2.8l1.2-1 1.5 1.7A4 4 0 0 1 12 3a4 4 0 0 1 1.7.5l1.5-1.7 1.2 1L15 4.2A4 4 0 0 1 16 7H8a4 4 0 0 1 1-2.8zM6 9h12v6a6 6 0 0 1-12 0zm5.2 1.6v9.3h1.6v-9.3zM2 10h3v1.7H2zm17 0h3v1.7h-3zM2 15h3.4v1.7H2zm16.6 0H22v1.7h-3.4zM2.6 20.4l3.2-2.2 1 1.3-3.2 2.3zm18.8 0-3.2-2.2-1 1.3 3.2 2.3z';
const ADM_EXTRA_MAX = 5;            // weapons an admin can spawn on top of their four (keys 5 to 9)
const ADM_OHKO = 999;               // an OHKO hit's damage (their call, 2026-12-14: 999, not a full health bar's 150; server.js OHKO_DMG)
const ADM_TICK = 'M9.5 16.2 4.8 11.5l-1.6 1.6 6.3 6.3L21 7.9l-1.6-1.6z';
const admBug = () => `<svg class="at-bug" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${ADM_BUG}"/></svg>`;

const AdminTools = {
  el: null,
  on: {},          // what's in effect
  pend: {},        // what the panel shows, not yet ticked
  init() {
    for (const t of ADM_TOOLS) if (t.t === 'tog') this.on[t.k] = false; else if (t.t === 'num') this.on[t.k] = t.d;
    this.on.equip = 'ak';
    this.pend = Object.assign({}, this.on);
    const el = this.el = document.createElement('div');
    el.id = 'admtools'; el.className = 'hidden';
    document.body.appendChild(el);
    // (typing in it is for it only; Esc shuts it; a click off the panel too)
    el.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); });
    el.addEventListener('keyup', e => e.stopPropagation());
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || G.uiOpen !== 'admtools') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.close();
    }, true);
    el.addEventListener('mousedown', e => { this.downOff = e.target === el; });
    el.addEventListener('click', e => { if (e.target === el && this.downOff) this.close(); this.downOff = false; });
    $('btn-adtools').onclick = () => { if (G.uiOpen === 'admtools') this.close(); else this.open(); };
    this.sync();
  },
  /** what's in effect for k (nothing, for anyone who isn't an admin) */
  get(k) {
    if (Account.isAdmin()) return this.on[k];
    return k === 'octo' ? 1 : k === 'speed' ? 0 : false;
  },
  /** Octo Mode: how many fire at once */
  octo() { return clamp(Math.round(+this.get('octo') || 1), 1, 8); },
  /** Move Speed Boost: what your running speed is multiplied by */
  boost() { return 1 + clamp(+this.get('speed') || 0, 0, 300) / 100; },
  /** the bug: only for the Owner and admins (social.js tells the role; Admin.sync calls this) */
  sync() {
    const ok = Account.isAdmin();
    $('btn-adtools').classList.toggle('hidden', !ok);
    if (!ok && G.uiOpen === 'admtools') this.close();
  },
  /** after a reconnect: the server's switches again (net.js welcome) */
  resend() {
    if (!Account.isAdmin()) return;
    for (const t of ADM_TOOLS) if (t.net && this.on[t.k]) Net.send({ t: 'adm', k: t.k, on: true });
  },

  // ---------------------------------------------------------------- the panel
  open() {
    if (!Account.isAdmin()) return;
    if (G.uiOpen && G.uiOpen !== 'admtools') { UI.toast('Close what\'s open first.'); return; }
    G.uiOpen = 'admtools';
    Input.unlock();
    if (Chat.isTyping()) Chat.blur();
    this.pend = Object.assign({}, this.on);
    this.render();
    this.el.classList.remove('hidden', 'fading');
    Sfx.play('click', 0.6);
  },
  close() {
    if (G.uiOpen === 'admtools') G.uiOpen = null;
    if (this.el.classList.contains('hidden')) return;
    this.el.classList.add('fading');
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => { this.el.classList.add('hidden'); this.el.classList.remove('fading'); }, 160);
    if (G.state === 'match' || G.state === 'range' || (G.state === 'lobby' && G.player && !G.player.unarmed)) Input.lock();
    Sfx.play('click', 0.5);
  },
  row(t) {
    const v = this.pend[t.k], lit = t.t === 'tog' ? !!this.on[t.k] : t.t === 'num' ? this.on[t.k] !== t.d : false;
    const tick = `<button class="at-ok${t.t === 'act' ? ' wide' : ''}" data-ok="${t.k}" title="${t.t === 'act' ? 'Do it' : 'Put it into effect'}"><svg viewBox="0 0 24 24"><path d="${ADM_TICK}"/></svg></button>`;
    let ctl = '';
    if (t.t === 'tog') ctl = `<button class="at-tog${v ? ' on' : ''}" data-tog="${t.k}"><i></i></button>`;
    else if (t.t === 'num') ctl = `<div class="at-num"><span class="at-ud"><button data-up="${t.k}">&#9650;</button><button data-dn="${t.k}">&#9660;</button></span><input data-num="${t.k}" value="${v}" inputmode="numeric"></div>`;
    else if (t.t === 'pick') ctl = `<select class="at-sel" data-pick="${t.k}">${Object.values(WEAPON_DEFS).map(d => `<option value="${d.id}"${d.id === v ? ' selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}</select>`;
    return `<div class="at-row ${t.t}${lit ? ' lit' : ''}" data-k="${t.k}"><div class="at-t"><b>${admBug()}${escapeHtml(t.n)}</b><span>${escapeHtml(t.s)}</span></div>${ctl}${tick}`
      + (t.t === 'num' ? `<input type="range" class="at-sl" data-sl="${t.k}" min="${t.min}" max="${t.max}" step="${t.step}" value="${v}">` : '') + `</div>`;
  },
  render() {
    const el = this.el;
    el.innerHTML = `<div class="at-panel"><button class="at-x" data-x title="Close"><svg viewBox="0 0 24 24"><path d="${ADM_ICONS.x}"/></svg></button>`
      + `<div class="at-h">${admBug()}Admin Tools</div><div class="at-grid">${ADM_TOOLS.map(t => this.row(t)).join('')}</div></div>`;
    el.querySelector('[data-x]').onclick = () => this.close();
    const num = (k, v) => {
      const t = ADM_TOOLS.find(x => x.k === k);
      v = clamp(Math.round((+v || 0) / t.step) * t.step, t.min, t.max);
      this.pend[k] = v;
      const row = el.querySelector(`.at-row[data-k="${k}"]`);
      row.querySelector('[data-num]').value = v; row.querySelector('[data-sl]').value = v;
    };
    el.querySelectorAll('[data-tog]').forEach(b => b.onclick = () => { const k = b.dataset.tog; this.pend[k] = !this.pend[k]; b.classList.toggle('on', this.pend[k]); Sfx.play('click', 0.5); });
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const k = b.dataset.up; num(k, this.pend[k] + ADM_TOOLS.find(x => x.k === k).step); Sfx.play('click', 0.4); });
    el.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => { const k = b.dataset.dn; num(k, this.pend[k] - ADM_TOOLS.find(x => x.k === k).step); Sfx.play('click', 0.4); });
    el.querySelectorAll('[data-num]').forEach(i => i.onchange = () => num(i.dataset.num, i.value));
    el.querySelectorAll('[data-sl]').forEach(i => i.oninput = () => num(i.dataset.sl, i.value));
    el.querySelectorAll('[data-pick]').forEach(s => s.onchange = () => { this.pend[s.dataset.pick] = s.value; });
    el.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => {
      b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
      this.apply(b.dataset.ok);
    });
    el.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.4)));
  },
  /** the tick: k into effect (a switch, a number), or done (Equip Weapon, Delete Current Weapon, Leave) */
  apply(k) {
    const t = ADM_TOOLS.find(x => x.k === k);
    if (!t || !Account.isAdmin()) return;
    if (k === 'equip') return this.equip(this.pend.equip);
    if (k === 'clear') return this.deleteWeapon();
    if (k === 'leave') return this.leave();
    this.on[k] = this.pend[k];
    if (t.net) Net.send({ t: 'adm', k, on: !!this.on[k] });
    if ((k === 'ammo' || k === 'reserve') && G.player && !G.player.unarmed) { UI.onAmmo(); UI.updateHotbarCounts(); }     // (∞ or the counts again)
    const row = this.el.querySelector(`.at-row[data-k="${k}"]`);
    if (row) row.classList.toggle('lit', t.t === 'tog' ? !!this.on[k] : this.on[k] !== t.d);
    Sfx.play('equip', 0.6);
  },
  /** where you can have weapons: a match, the range, and (theirs, 2026-12-14) the lobby; not watching one */
  armed() {
    const p = G.player;
    if (p && p.alive && (G.state === 'match' || G.state === 'range' || G.state === 'lobby')) return p;
    UI.toast(G.state === 'spec' ? 'Not while you watch a match.' : 'Not right now.');
    return null;
  },
  /** the hotbar's changed: drawn again, and the others in your match told (net.js setLoad) */
  hotbarChanged(p) {
    UI.renderHotbar(); UI.onWeaponChanged();
    if (G.state === 'match' && Match.net) Net.send({ t: 'load', l: p.loadout.slice() });
    else if (G.state === 'lobby' && Net.online) Net.send({ t: 'load', l: p.unarmed ? [] : p.loadout.slice() });     // (the lobby's others see it in your hands)
  },
  /** Equip Weapon (their ask, 2026-12-14): any weapon, yours or not, into a new slot after your utility (in a match
      too: it takes nobody's place), out in your hands at once. It stays through rounds and lives (character.js extra,
      setLoadout) till you delete it. The lobby: just the ones you spawn, in first person, as in a match */
  equip(id) {
    const p = this.armed(), def = WEAPON_DEFS[id];
    if (!p || !def) return;
    p.extra = p.extra || [];
    if (p.extra.length >= ADM_EXTRA_MAX) { UI.toast('Your hotbar\'s full: delete one first.'); return; }
    if (G.state === 'lobby' && p.unarmed) { p.loadout = []; p.baseN = 0; }        // (the lobby's own four aren't yours to hold there)
    // (another of one already there: each copy has its own rounds, character.js dupAdd; a new one's full)
    const had = p.loadout.includes(id);
    if (had) p.dupAdd(id);
    p.extra.push(id);
    p.loadout.push(id);
    if (!had) p.refillOne(id);
    if (p.unarmed) { p.equip(p.loadout.length - 1); p.setUnarmed(false); }
    else p.equip(p.loadout.length - 1);
    this.hotbarChanged(p);
    Sfx.play('equip', 0.8);
  },
  /** Delete Current Weapon (their ask, 2026-12-14): the one in your hands off your hotbar, the next one out; none
      left: empty hands, as in the lobby (there: the lobby as ever, third person). A match's next round gives you
      your four picks again; a spawned one you delete is gone for good */
  deleteWeapon() {
    const p = this.armed();
    if (!p) return;
    if (p.unarmed || !p.loadout.length) { UI.toast('Nothing in your hands.'); return; }
    const s = p.slot, bn = p.baseN === undefined ? 4 : p.baseN;
    if (p.nadeState) p.nadeState = null;
    const gone = p.loadout[s];
    p.loadout.splice(s, 1);
    p.dupGone(s, gone);                 // (copies of it: theirs move with their slots. character.js)
    if (s < bn) p.baseN = bn - 1; else if (p.extra) p.extra.splice(s - bn, 1);
    if (p.lastSlot > s) p.lastSlot--; else if (p.lastSlot === s) p.lastSlot = 0;
    if (!p.loadout.length) {
      p.slot = 0;
      p.setUnarmed(true);
      if (G.state === 'lobby') { p.loadout = Settings.data.loadout.slice(); p.baseN = 4; }
    } else p.equip(Math.min(s, p.loadout.length - 1));
    this.hotbarChanged(p);
    Sfx.play('click', 0.7);
  },
  /** Leave Current Match: back to the lobby, in the same server (the range and watching someone too) */
  leave() {
    if (G.state === 'match') Match.leave();
    else if (G.state === 'range') Range.backToLobby();
    else if (G.state === 'spec') Spec.stop();
    else { UI.toast('You\'re not in a match.'); return; }
    this.close();
  },
  /** Explosive Hands: a blast where it hit that throws everyone in it, you too, and hurts no one (their asks,
      2026-12-14: "does none damage just explode the other player off", then "it should be blowing anyone"). The
      others' games throw their own player (net.js 'boom'), in a match or the lobby */
  boom(at, owner, id) {
    Combat.detonate({ owner, id, def: { radius: 8, damage: 0 }, pos: at.clone() });
    if (owner && owner.isPlayer) Net.fx({ k: 'boom', w: id, o: Net.vec(at), f: 8 });
  }
};
