/* =====================================================================
   profile.js — a player's small profile, from the lobby (their ask and video,
   2026-12-16, Rivals' layout in our style). Point at someone (yourself too)
   and a pill on them, under their name, says "Double click to view profile";
   the first click or tap on them: "Click again" / "Tap again to view
   profile". The second: the world blurs, three dots while it loads, then their card: their
   picture, wins and win rate in gold, their name, device and @username,
   Level (the star), Streak (a flame) and Eliminations, then the four weapons
   they've held the longest (Most Played Weapons). Under it a red X, and for
   someone else Invite to PARTY (green) and Challenge 1v1 (orange).
   ===================================================================== */
'use strict';

const PF_DOTS_MS = 450;                 // the loading dots, at the least (about Rivals')
const PF_TAP_MS = 1600;                 // a finger: how long the first tap waits for the second
const PF_ICONS = {
  trophy: 'M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm-1 4v1a2 2 0 0 0 1.1 1.8C7 9.5 7 9.3 7 9V7zm12 0h-1v2c0 .3 0 .5-.1.8A2 2 0 0 0 18 8z',
  flame: FLAME_PATH,                    // (the streak's own flame: progress.js)
  aim: 'M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z'
};
const pfSvg = (k, cls) => `<svg class="${cls || 'pfi'}" viewBox="0 0 24 24"><path d="${PF_ICONS[k]}"/></svg>`;
/** a made-up player's totals (the lobby's people offline: the same every time for a name) */
function pfBotStats(name, lv) {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  const matches = Math.round(lv * (4 + r() * 6) + r() * 20), wins = Math.round(matches * (0.3 + r() * 0.35));
  const mp = WEAPONS_BY_SLOT.map(l => l[Math.floor(r() * l.length)].id);          // (one of each kind)
  return { matches, wins, kills: Math.round(wins * (2 + r() * 3) + matches), mp };
}

const Profile = {
  el: null, pill: null, view: null, tapA: null, tapT: 0, mx: -1, my: -1, hovA: null,

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'pfscr'; el.className = 'hidden';
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-pf]');
      if (b) this.act(b.dataset.pf, b);
      else if (!e.target.closest('.pf-card')) this.close();
    });
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || G.uiOpen !== 'profile') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.close();
    }, true);
    const pill = this.pill = document.createElement('div');
    pill.id = 'pfpill'; pill.className = 'off';
    document.body.appendChild(pill);
    const cv = $('game-canvas');
    cv.addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; });
    cv.addEventListener('mouseleave', () => { this.mx = -1; });
    // (a click on someone: the first of two, as a finger's tap; a double click is two of them)
    cv.addEventListener('click', e => { if (Input.scheme !== 'touch') this.tap(e.clientX, e.clientY, true); });
  },
  /** who's under that point of the screen (the lobby, you too): the nearest one */
  at(x, y) {
    if (G.state !== 'lobby' || G.uiOpen || Input.locked || Chat.isTyping()) return null;
    const cam = World.camera, v = this._v || (this._v = new THREE.Vector3()), W = innerWidth, H = innerHeight;
    let best = null, bd = Infinity;
    for (const a of G.agents) {
      if (!a.alive || a.netHidden || !(a.kind === 'player' || a.kind === 'npc' || a.kind === 'remote')) continue;
      if (a === G.player && G.cam.mode === 'fp') continue;
      v.set(a.pos.x, a.pos.y + a.height + 0.25, a.pos.z).project(cam);
      if (v.z > 1) continue;
      const top = (1 - v.y) / 2 * H, cx = (v.x + 1) / 2 * W;
      v.set(a.pos.x, a.pos.y, a.pos.z).project(cam);
      const bot = (1 - v.y) / 2 * H, half = Math.max(10, (bot - top) * 0.26);
      if (x < cx - half || x > cx + half || y < top || y > bot) continue;
      const d = a.pos.distanceTo(cam.position);
      if (d < bd && d < 60) { bd = d; best = a; }
    }
    return best;
  },
  /** a finger's quick tap on the screen (mobile.js): the first shows the pill, the second (on them) opens it */
  tap(x, y, mouse) {
    const a = this.at(x, y), now = performance.now();
    if (!a) { this.tapA = null; return; }
    if (this.tapA === a && now - this.tapT < PF_TAP_MS) { this.tapA = null; this.open(a); return; }
    this.tapA = a; this.tapT = now; this.tapMouse = !!mouse;
  },
  /** each frame: the pill, on whoever the pointer's over (or the first click or tap was on), on the middle of their torso */
  update() {
    let a = null, text = '';
    if (G.state === 'lobby' && !G.uiOpen) {
      if (this.tapA && performance.now() - this.tapT < PF_TAP_MS && G.agents.includes(this.tapA) && this.tapA.alive) { a = this.tapA; text = (this.tapMouse ? 'Click' : 'Tap') + ' again to view profile'; }
      else if (this.mx >= 0 && Input.scheme !== 'touch' && !Input.locked) { a = this.at(this.mx, this.my); text = 'Double click to view profile'; }
    }
    let on = !!a, x = 0, y = 0;
    if (on) {
      // (the middle of the torso, their ask 2026-12-17: the rig's UpperTorso, 0.275 up it (the torso's meshes reach from
      // 0.95 to 2.0 over the feet, the joint's at 1.2), so it follows a crouch or a lean; no rig: 0.57 of the height)
      const v = this._w || (this._w = new THREE.Vector3()), ut = a.rig && a.rig.joints && a.rig.joints.UpperTorso;
      if (ut) ut.localToWorld(v.set(0, 0.275, 0)); else v.set(a.pos.x, a.pos.y + a.height * 0.57, a.pos.z);
      v.project(World.camera);
      if (v.z > 1) on = false;
      x = (v.x + 1) / 2 * innerWidth; y = (1 - v.y) / 2 * innerHeight;
    }
    if (on !== this.pillOn) { this.pillOn = on; this.pill.classList.toggle('off', !on); }
    if (!on) return;
    if (text !== this.pillText) { this.pillText = text; this.pill.textContent = text; }
    const z = UI.scale || 1;
    this.pill.style.transform = `translate(${(x / z).toFixed(1)}px, ${(y / z).toFixed(1)}px) translate(-50%, -50%)`;
  },

  // ---------------------------------------------------------------- the card
  /** what the card shows of someone */
  data(a) {
    const S = Settings.data;
    if (a === G.player) {
      return { me: true, name: Account.user ? Account.shownName() : a.name, u: Account.user ? Account.user.name : null, dev: NET_DEV, lv: Progress.level().lv, sk: S.streak | 0,
        wins: S.stats.wins | 0, matches: S.stats.matches | 0, kills: S.stats.kills | 0, mp: mostPlayed(S.wstats, S.loadout), colors: a.colors, paint: S.paint };
    }
    if (a.kind === 'remote') {
      const p = Net.players.get(a.netId) || [...Net.players.values()].find(o => o.agent === a);
      if (!p) return null;
      return { p, name: p.name, u: p.u || null, dev: p.dev || 'pc', lv: p.lv || 1, sk: p.sk | 0, wins: p.wins | 0, matches: Math.max(p.wins | 0, p.mt | 0), kills: p.kills | 0,
        mp: Array.isArray(p.mp) && p.mp.length ? p.mp.filter(id => WEAPON_DEFS[id]) : null, colors: p.colors, paint: p.paint, card: Party.cardOf(p) };
    }
    const pr = Progress.botProfile(a.name), st = pfBotStats(a.name, pr.level);
    return { a, name: a.name, u: pr.user, dev: pr.dev, lv: pr.level, sk: pr.streak | 0, wins: st.wins, matches: st.matches, kills: st.kills, mp: st.mp, colors: a.colors, paint: a.paint, card: Party.cardOf(a) };
  },
  open(a) {
    if (G.state !== 'lobby' || G.uiOpen) return;
    const d = this.data(a);
    if (!d) return;
    G.uiOpen = 'profile';
    Input.unlock();
    this.view = d;
    const el = this.el;
    clearTimeout(el._t); clearTimeout(this.dotT);
    el.innerHTML = '<div class="pf-bg"></div><div class="pf-dots"><i></i><i></i><i></i></div>';
    el.classList.remove('hidden', 'out', 'shown');
    void el.offsetWidth; el.classList.add('in');
    Sfx.play('click', 0.6);
    this.dotT = setTimeout(() => { if (this.view === d && G.uiOpen === 'profile') this.render(); }, PF_DOTS_MS);
  },
  close(quiet) {
    if (G.uiOpen !== 'profile') return;
    G.uiOpen = null;
    this.view = null;
    clearTimeout(this.dotT);
    const el = this.el;
    el.classList.remove('in'); el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out', 'shown'); el.innerHTML = ''; }, 170);
    if (!quiet) Sfx.play('click', 0.5);
  },
  render() {
    const d = this.view;
    if (!d) return;
    const rate = d.matches ? (d.wins / d.matches * 100) : 0, fmt = n => (n | 0).toLocaleString();
    // (one of each kind: a weapon's slot says which, so an older game's list, the four held longest, still reads right)
    const tiles = (d.mp || []).slice(0, 4).map((id, i) => `<div class="pf-w" style="--i:${i}"><small>${SLOT_NAMES[WEAPON_DEFS[id].slot]}</small><img src="${UI.pickIcon(id)}" alt=""><span>${escapeHtml(WEAPON_DEFS[id].name)}</span></div>`).join('')
      || '<div class="pf-none">No matches played yet</div>';
    const pageA = `<div class="pf-pg on" data-pg="0">${pfSvg('trophy', 'pfi gold')}<b class="pf-big">${fmt(d.wins)}</b><span class="pf-sm">wins</span>`
      + `<b class="pf-big">${rate.toFixed(1)}%</b><span class="pf-sm">win rate</span></div>`;
    const pageB = `<div class="pf-pg" data-pg="1">${pfSvg('aim', 'pfi gold')}<b class="pf-big">${fmt(d.kills)}</b><span class="pf-sm">eliminations</span>`
      + `<b class="pf-big">${fmt(d.matches)}</b><span class="pf-sm">matches</span></div>`;
    const other = !d.me, inParty = other && d.card && Party.has(d.card.key);
    this.el.innerHTML = '<div class="pf-bg"></div><div class="pf-wrap"><div class="pf-card">'
      + `<div class="pf-l"><img class="pf-av" src="${UI.headshot({ colors: d.colors })}" alt=""><div class="pf-pgs">${pageA}${pageB}</div>`
      + '<div class="pf-dotsel"><button class="on" data-pf="pg" data-k="0"></button><button data-pf="pg" data-k="1"></button></div></div>'
      + `<div class="pf-r"><div class="pf-nm"><b${d.paint && PAINT_BY_ID[d.paint] ? ` style="color:${PAINT_BY_ID[d.paint].color}"` : ''}>${escapeHtml(d.name)}</b>${socSvg(d.dev, 'dv')}</div>${d.u ? `<div class="pf-u">@${escapeHtml(d.u)}</div>` : '<div class="pf-u">Guest</div>'}`
      + `<div class="pf-stats"><div class="pf-st">${Progress.badgeHtml(d.lv, 0)}<span>Level</span></div>`
      + `<div class="pf-st"><span class="pf-fl">${pfSvg('flame', 'pfi flame')}<b>${d.sk | 0}</b></span><span>Streak</span></div>`
      + `<div class="pf-st"><span class="pf-fl">${pfSvg('aim', 'pfi aim')}</span><span>${fmt(d.kills)} Elims</span></div></div>`
      + `<div class="pf-mh">Most Played Weapons</div><div class="pf-ws">${tiles}</div></div></div>`
      + `<div class="pf-btns"><button class="pf-b x" data-pf="close" title="Close (Esc)">${pfSvg('x')}</button>`
      + (other ? `<button class="pf-b party" data-pf="party"${inParty || !Party.isLead() ? ' disabled' : ''}><small>${inParty ? 'In your' : 'Invite to'}</small>PARTY</button>`
        + `<button class="pf-b duel" data-pf="duel"><small>Challenge</small>1v1</button>` : '')
      + '</div></div>';
    this.el.classList.add('shown');
  },
  act(k, b) {
    const d = this.view;
    if (k === 'close') { this.close(); return; }
    if (k === 'pg') {
      this.el.querySelectorAll('.pf-pg').forEach(p => p.classList.toggle('on', p.dataset.pg === b.dataset.k));
      this.el.querySelectorAll('.pf-dotsel button').forEach(x => x.classList.toggle('on', x === b));
      Sfx.play('click', 0.4);
      return;
    }
    if (!d || d.me) return;
    if (k === 'party') {
      if (!Party.isLead()) { UI.toast('Only your party\'s leader can invite.'); return; }
      const c = Object.assign({}, d.card, { where: 'here' });
      Party.invite(c);
      this.close(true);
      return;
    }
    if (k === 'duel') {
      if (d.p) { Social.duelSend(d.p); this.close(true); }
      else if (d.a) { this.close(true); this.duelBot(d.a); }
    }
  },
  /** offline: a 1v1 against one of the lobby's people (their name and look; a bot plays it) */
  duelBot(a) {
    if (Net.online || G.state !== 'lobby' || G.uiOpen) return;
    Chat.say(a, pick(['bet', 'ok lets go', 'sure lol', 'youre on']));
    Match.queue(stationOf('1v1'), 0, [[], [{ name: a.name, skin: a.colors.skin, shirt: a.colors.shirt, pants: a.colors.pants }]]);
  }
};
