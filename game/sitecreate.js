/* =====================================================================
   sitecreate.js — the website's Create (their ask, 2026-12-17: "I want
   the edit maps is in website's create section and not in game", and
   Maps for Each Mode with it, out of the game's Admin Tools). Laid out as
   Roblox's Creator Hub (Creations > Experiences), in the website's look:
   a menu down the left (Creations, Maps for Each Mode), the maps as cards
   (their picture, name, whether they're in the game, who's editing now),
   Create Map, and on each card Edit in Studio (the Map Studio's own page,
   in a tab of its own, as Roblox's Create opens Studio: studiopage.js),
   History, Take out of the game and (the Owner) Delete. The Owner and
   admins only. site.js routes /create and /create/modes here.
   ===================================================================== */
'use strict';

(window.SitePages = window.SitePages || {}).create = (S, tab) => {
  const { call, esc, toast, said, page, title, ensureWho, needLogin, nav, who, setWho, $, $$ } = S;
  const MAP_ICON = '<svg viewBox="0 0 24 24"><path d="M15 4 9 2 3 4v18l6-2 6 2 6-2V2zM9 4.3l6 2v13.4l-6-2zM5 5.4l2-.7v13.4l-2 .7zm14 13.2-2 .7V5.9l2-.7z"/></svg>';
  const ICON = {
    plus: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
    dots: 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    edit: 'M3 17.3V21h3.7L17.8 9.9l-3.7-3.7zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z',
    hist: 'M13 3a9 9 0 1 1-8.5 12h2.2A7 7 0 1 0 6 9.5L8.5 12H2V5.5l2.6 2.6A9 9 0 0 1 13 3zm-1 4h2v5.2l4 2.4-1 1.7-5-3z',
    out: 'M12 2 5 9h4v6h6V9h4zM5 18h14v3H5z',
    del: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm3 2v8h2v-8zm4 0v8h2v-8z',
    x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
    tick: 'M9.5 16.2 4.8 11.5l-1.6 1.6 6.3 6.3L21 7.9l-1.6-1.6z',
    maps: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
    modes: 'M4 5h16v3H4zm0 5.5h16v3H4zM4 16h16v3H4z'
  };
  const svg = (k, c) => `<svg class="${c || 'ci'}" viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg>`;
  const ago = ms => {
    if (!ms) return 'a while ago';
    const s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 90) return 'just now';
    const u = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
    let i = 0;
    while (i < u.length - 1 && s >= u[i + 1][0]) i++;
    const n = Math.floor(s / u[i][0]);
    return `${n} ${u[i][1]}${n === 1 ? '' : 's'} ago`;
  };
  const when = ms => (ms ? new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const pic = (id, pics) => (pics && pics[id] ? `<img alt="" src="/mappic/${encodeURIComponent(id)}.jpg?v=${pics[id]}" loading="lazy">` : `<div class="cr-ph">${MAP_ICON}</div>`);
  const studio = q => { const w = window.open('/studio?' + q, '_blank'); if (!w) location.href = '/studio?' + q; };
  const style = document.createElement('style');
  style.textContent = CREATE_CSS;
  document.head.appendChild(style);

  /** not the Owner's or an admin's: why (and a role the server says is gone comes off the top bar) */
  function refuse(text, gone) {
    if (gone) { const w = who(); if (w && w.role) { setWho(Object.assign({}, w, { role: null })); nav(); } }
    page().classList.remove('wide');
    page().innerHTML = `<div class="panel hero"><h1>Create</h1><div class="sub">${esc(text)}</div><a class="btn big" href="/home">Back to Home</a></div>`;
  }
  /** an answer that isn't ok: logged out, off to log in; not staff any more, refused; else a note (the page as it was) */
  function failed(r, first) {
    if (r.out) { said(r); return; }
    if (/Owner and admins/.test(r.error || '')) { refuse('Making and editing maps is for the Owner and admins.', true); return; }
    if (first) page().innerHTML = `<div class="panel empty">${esc(r.error || 'That didn\'t work.')}</div>`;
    else toast(r.error || 'That didn\'t work.', true);
  }
  /** the frame: the menu down the left, the page on the right */
  function shell(on, body) {
    const it = (k, href, label, ic) => `<a class="cr-nav${on === k ? ' on' : ''}" href="${href}">${svg(ic)}<span>${label}</span></a>`;
    page().classList.add('wide');
    page().innerHTML = `<div class="cr"><aside class="cr-side panel"><div class="cr-hub">Creator Hub</div>${it('maps', '/create', 'Creations', 'maps')}${it('modes', '/create/modes', 'Maps for Each Mode', 'modes')}`
      + `<div class="cr-note">The Map Studio opens in a tab of its own, as Roblox's Create opens Studio.</div></aside><section class="cr-main">${body}</section></div>`;
  }

  // ---------------------------------------------------------------- Creations: the maps
  let st = null, stKey = '', timer = 0;
  async function maps(first) {
    const r = await call('maps');
    if (!r.ok) { failed(r, first); return; }
    // (fetched again every 15 s: drawn again only if something's changed, and then without the cards coming in again)
    const key = JSON.stringify(r);
    if (!first && key === stKey && $('.cr-grid', page())) {
      for (const s of $$('.cr-by [data-at]', page())) { const t = ago(+s.dataset.at); if (s.textContent !== t) s.textContent = t; }
      return;
    }
    st = r; stKey = key;
    drawMaps();
  }
  function drawMaps() {
    const r = st, drafts = r.drafts || [], live = r.live || [], built = r.built || [];
    const draftOf = id => drafts.find(d => d.id === id), liveOf = id => live.find(e => e.id === id), isBuilt = id => built.some(m => m.id === id);
    const card = (id, name, kind, d, l, i) => {
      const status = l ? ['pub', kind === 'built' ? 'Edited · in the game' : 'In the game'] : d ? ['draft', kind === 'built' ? 'Edited · not published' : 'Not published'] : ['orig', 'Original'];
      const ed = d && d.ed && d.ed.length ? `<div class="cr-ed" title="${esc(d.ed.join(', '))}">${esc(d.ed.slice(0, 2).join(', '))}${d.ed.length > 2 ? ' +' + (d.ed.length - 2) : ''} editing now</div>` : '';
      const line = l ? `Published by ${esc(l.by)} · <span data-at="${+l.at || 0}" title="${esc(when(l.at))}">${ago(l.at)}</span>`
        : d ? `Changed by ${esc(d.by)} · <span data-at="${+d.at || 0}" title="${esc(when(d.at))}">${ago(d.at)}</span>` : kind === 'built' ? 'The game\'s own map' : '';
      return `<div class="cr-card" style="--i:${i}" data-id="${esc(id)}"><button class="cr-pic" data-act="edit" title="Edit in Studio">${pic(id, r.pics)}<span class="cr-st ${status[0]}">${status[1]}</span></button>`
        + `<div class="cr-in"><b title="${esc(name)}">${esc(name)}</b><div class="cr-by">${line}</div>${d && d.mk ? `<div class="cr-by">Made by ${esc(d.mk)}</div>` : ''}${ed}</div>`
        + `<button class="cr-dots" data-act="menu" title="More" aria-label="More">${svg('dots')}</button></div>`;
    };
    let i = 0;
    const mine = drafts.filter(d => !isBuilt(d.id)).sort((a, b) => b.at - a.at).map(d => card(d.id, d.name, 'mine', d, liveOf(d.id), i++)).join('');
    const game = built.map(m => { const d = draftOf(m.id); return card(m.id, (d && d.name) || m.name, 'built', d, liveOf(m.id), i++); }).join('');
    $('.cr-main', page()).innerHTML = `<div class="cr-top"><div class="grow"><h1>Creations</h1><div class="sub">Build maps together in the Map Studio: everyone with a map open sees the others' changes as they make them.</div></div>`
      + `<button class="btn big" data-act="new">${svg('plus')}Create Map</button></div>`
      + `<div class="panel cr-sec" style="--i:1"><h2>Your Maps <span class="c">${drafts.filter(d => !isBuilt(d.id)).length}</span></h2>`
      + (mine ? `<div class="cr-grid">${mine}</div>` : '<div class="empty">None yet: Create Map makes one.</div>') + '</div>'
      + `<div class="panel cr-sec" style="--i:2"><h2>The Game's Maps <span class="c">published, an edited one takes the original's place; the original stays, to go back to</span></h2><div class="cr-grid">${game}</div></div>`;
  }
  /** a card's menu: Edit in Studio, History, Take out of the game, Delete */
  function menu(btn, id) {
    closeMenu();
    const r = st, l = (r.live || []).find(e => e.id === id), d = (r.drafts || []).find(e => e.id === id), b = (r.built || []).some(m => m.id === id);
    const m = document.createElement('div');
    m.className = 'cr-menu';
    m.innerHTML = `<button data-mact="edit">${svg('edit')}Edit in Studio</button>`
      + (d ? `<button data-mact="hist">${svg('hist')}History</button>` : '')
      + (l ? `<button data-mact="unpub">${svg('out')}${b ? 'Put the original back' : 'Take out of the game'}</button>` : '')
      + (r.owner && d && !b ? `<button class="no" data-mact="del">${svg('del')}Delete</button>` : '');
    document.body.appendChild(m);
    const rc = btn.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, rc.right - m.offsetWidth)) + 'px';
    m.style.top = (rc.bottom + 6 + m.offsetHeight > innerHeight ? rc.top - m.offsetHeight - 6 : rc.bottom + 6) + 'px';
    m.dataset.id = id;
  }
  function closeMenu() { const m = $('.cr-menu'); if (m) m.remove(); }
  /** a box in the middle of the page (History, New map, a question) */
  function modal(html, wide) {
    const box = document.createElement('div');
    box.className = 'mod';
    box.innerHTML = `<div class="panel mbox${wide ? ' wide' : ''}"><button class="mx" title="Close" aria-label="Close">${svg('x', '')}</button>${html}</div>`;
    const close = () => { box.remove(); document.removeEventListener('keydown', esc1); };
    const esc1 = e => { if (e.key === 'Escape') close(); };
    box.addEventListener('pointerdown', e => { if (e.target === box) close(); });
    $('.mx', box).onclick = close;
    document.addEventListener('keydown', esc1);
    document.body.appendChild(box);
    box.close = close;
    return box;
  }
  function newMap() {
    const box = modal(`<h2>Create Map</h2><div class="sub">A floor, walls round it and five starts a side to begin with. There's no size to pick: build as far out as you like, and put up Invisible Walls where players must stop.</div>`
      + `<label class="f" style="margin-top:6px">Name<input type="text" maxlength="24" placeholder="Name it" class="cr-nm"></label><div class="err"></div>`
      + `<div class="macts"><button class="btn dark" data-x>Cancel</button><button class="btn" data-go>Create and open the Studio</button></div>`);
    const inp = $('.cr-nm', box), go = () => {
      const n = inp.value.trim().replace(/\s+/g, ' ');
      if (!n) { $('.err', box).textContent = 'Name the map first.'; inp.focus(); return; }
      box.close();
      studio('new=' + encodeURIComponent(n.slice(0, 24)));
      toast('The Map Studio is opening in a new tab.');
      setTimeout(() => maps(), 4000);
    };
    $('[data-x]', box).onclick = () => box.close();
    $('[data-go]', box).onclick = go;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => inp.focus(), 30);
  }
  async function history(id) {
    const d = (st.drafts || []).find(e => e.id === id), name = d ? d.name : id;
    const box = modal(`<h2>History <span class="c">${esc(name)}</span></h2><div class="cr-hl"><div class="spin"></div></div>`
      + '<div class="hint">Who started it, who changed it and how much (as Undo counts them), who published it: the last 150. Restore puts the map back as it was then (anyone editing it sees that at once); it\'s in the history too, so it can be undone the same way.</div>', true);
    const r = await call('maphist', { id });
    const list = $('.cr-hl', box);
    if (!list) return;
    if (!r.ok) { list.innerHTML = `<div class="empty">${esc(r.error || 'That didn\'t work.')}</div>`; return; }
    const built = st.built || [];
    const by = n => `<b>${esc(n || 'Someone')}</b>`;
    // (Restore (their ask, 2026-12-21: "I want the history restoreable"): an entry the server kept the map from, e.pre)
    const tip = e => {
      const t = when(e.k === 'edit' ? e.t0 || e.at : e.at);
      return e.k === 'pub' ? `Put the map back as it was published${e.rev ? ` (version ${e.rev})` : ''}, ${t}` : e.k === 'new' ? `Put the map back as it was when it was started, ${t}`
        : e.k === 'restore' ? `Put the map back as it was before this restore, ${t}` : `Put the map back as it was before ${e.by || 'these'}'s changes, ${t}`;
    };
    const line = e => {
      const base = e.base ? (built.find(m => m.id === e.base) || {}).name : null;
      const what = e.k === 'new' ? `${by(e.by)} started it${base ? ' from ' + esc(base) : ''}` : e.k === 'pub' ? `${by(e.by)} published it${e.rev ? ` (version ${e.rev})` : ''}`
        : e.k === 'unpub' ? `${by(e.by)} took it out of the game` : e.k === 'restore' ? (e.toK === 'orig' ? `${by(e.by)} restored it to the original` : `${by(e.by)} restored it to how it was ${esc(when(e.toAt))}`)
          : `${by(e.by)} changed it${e.n ? `: ${e.n} ${e.n === 1 ? 'change' : 'changes'}` : ''}`;
      const rs = e.pre ? `<button class="cr-rs" data-i="${e.i}" title="${esc(tip(e))}">Restore</button>` : '';
      return `<div class="cr-he ${esc(e.k)}"><i></i><div><div>${what}</div><span title="${esc(when(e.at))}">${ago(e.at)} · ${esc(when(e.at))}</span></div>${rs}</div>`;
    };
    // (the original (their ask, 2026-12-21: "there should be a one more option and thats original and it lets you to restore
    // the original one like other restore"): last, the game's own map it was made from)
    const baseId = r.base || (d && d.base) || ((r.log || []).find(e => e.base) || {}).base || (built.some(m => m.id === id) ? id : null), baseMap = baseId ? built.find(m => m.id === baseId) : null;
    const draw = log => {
      const L = (log || []).slice().reverse();
      const made = r.made && !(log || []).some(e => e.k === 'new') ? `<div class="cr-he new"><i></i><div><div>${by(r.made.by)} started it</div><span>${esc(when(r.made.at))}</span></div></div>` : '';
      const orig = baseMap ? `<div class="cr-he orig"><i></i><div><div>The original: the game's own <b>${esc(baseMap.name)}</b></div><span>as the game has it now</span></div><button class="cr-rs cr-ro" title="Put the map back to the game's own ${esc(baseMap.name)}">Restore</button></div>` : '';
      list.innerHTML = L.length || made || orig ? L.map(line).join('') + made + orig : '<div class="empty">Nothing yet: changes and publishes show here.</div>';
      const ro = $('.cr-ro', list);
      if (ro) ro.onclick = () => {
        const ok = modal(`<h2>Restore the original?</h2><div class="sub">Put the map back to the game's own ${esc(baseMap.name)}. Anyone editing it sees that at once; it's not in the game till someone publishes it. The map as it is now stays in the history, to restore again.</div><div class="macts"><button class="btn dark" data-x>Cancel</button><button class="btn" data-go>Restore</button></div>`);
        $('[data-x]', ok).onclick = () => ok.close();
        $('[data-go]', ok).onclick = async ev => {
          ev.target.disabled = true;
          const rr = await call('maporig', { id });
          ok.close();
          // (the server hasn't the original yet (nobody's opened it in the Map Studio since): the Studio does it)
          if (rr && rr.need === 'studio') { studio('map=' + encodeURIComponent(id) + '&orig=1'); toast('The Map Studio is opening in a new tab to restore the original.'); return; }
          if (said(rr, 'Restored the original: open it in the Map Studio to see it.')) draw(rr.log);
        };
      };
      list.querySelectorAll('.cr-rs').forEach(b => {
        b.onclick = () => {
          const e = (log || []).find(x => x.i === +b.dataset.i);
          if (!e) return;
          const ok = modal(`<h2>Restore?</h2><div class="sub">${esc(tip(e))}. Anyone editing it sees that at once; it's not in the game till someone publishes it. It's in the history too, so it can be undone the same way.</div><div class="macts"><button class="btn dark" data-x>Cancel</button><button class="btn" data-go>Restore</button></div>`);
          $('[data-x]', ok).onclick = () => ok.close();
          $('[data-go]', ok).onclick = async ev => {
            ev.target.disabled = true;
            const rr = await call('maprestore', { id, i: e.i });
            ok.close();
            if (said(rr, 'Restored: open it in the Map Studio to see it.')) draw(rr.log);
          };
        };
      });
    };
    draw(r.log);
  }
  function ask(text, ok, fn, red) {
    const box = modal(`<h2>${esc(ok)}?</h2><div class="sub">${esc(text)}</div><div class="macts"><button class="btn dark" data-x>Cancel</button><button class="btn${red ? ' red' : ''}" data-go>${esc(ok)}</button></div>`);
    $('[data-x]', box).onclick = () => box.close();
    $('[data-go]', box).onclick = async e => { e.target.disabled = true; await fn(); box.close(); };
  }
  async function mact(k, id) {
    closeMenu();
    const r = st, d = (r.drafts || []).find(e => e.id === id), b = (r.built || []).find(m => m.id === id), name = (d && d.name) || (b && b.name) || id;
    if (k === 'edit') { studio('map=' + encodeURIComponent(id)); toast('The Map Studio is opening in a new tab.'); return; }
    if (k === 'hist') { history(id); return; }
    if (k === 'unpub') {
      ask(b ? `"${name}" comes out of the game and the original ${b.name} goes back in. Your edit stays here, to publish again.` : `"${name}" comes out of the game. It stays here, to publish again.`,
        b ? 'Put the original back' : 'Take out of the game', async () => { if (said(await call('mapunpub', { id }), 'Done: every game has it now.')) await maps(); });
      return;
    }
    if (k === 'del') ask(`"${name}" is gone for good, and out of the game too.`, 'Delete', async () => { if (said(await call('mapdel', { id }), 'Deleted.')) await maps(); }, true);
  }

  // ---------------------------------------------------------------- Maps for Each Mode
  let mm = null, pend = null, dirty = false;
  const modeName = k => (k === 'ffa' ? 'Free For All' : k);
  const modePlayers = k => (k === 'ffa' ? 'up to 12 players' : k.split('v').reduce((a, n) => a + (+n || 0), 0) + ' players');
  async function modes(first) {
    const r = await call('modemaps');
    if (!r.ok) { failed(r, first); return; }
    mm = r;
    pend = {};
    for (const k of r.modes) pend[k] = ((r.m && r.m[k]) || r.def[k] || allMaps().map(m => m.id)).slice();
    dirty = false;
    drawModes();
  }
  /** the maps a match can be on: the game's arenas (not the lobby or the Shooting Range) and the published ones */
  function allMaps() {
    const out = mm.built.filter(m => m.id !== 'lobby' && m.id !== 'range').map(m => Object.assign({}, m, { name: (mm.live.find(e => e.id === m.id) || m).name }));
    for (const e of mm.live) if (!out.some(m => m.id === e.id) && e.id !== 'lobby' && e.id !== 'range') out.push({ id: e.id, name: e.name });
    return out;
  }
  function drawModes() {
    const maps0 = allMaps();
    const rows = mm.modes.map((k, i) => {
      const on = pend[k] || [];
      return `<div class="mm-row" data-mode="${esc(k)}" style="--i:${i}"><div class="mm-mode"><b>${esc(modeName(k))}</b><span>${modePlayers(k)} · ${on.length} map${on.length === 1 ? '' : 's'}</span></div><div class="mm-maps">`
        + maps0.map(m => `<button class="mm-map${on.includes(m.id) ? ' on' : ''}" data-mode="${esc(k)}" data-map="${esc(m.id)}" title="${on.includes(m.id) ? 'In' : 'Not in'} ${esc(modeName(k))}">`
          + `${pic(m.id, mm.pics)}<span class="mm-nm">${esc(m.name)}</span><i class="mm-tick">${svg('tick', '')}</i></button>`).join('') + '</div></div>';
    }).join('');
    $('.cr-main', page()).innerHTML = `<div class="cr-top"><div class="grow"><h1>Maps for Each Mode</h1><div class="sub">A lit map is in that mode's vote. Any map can go in any mode; each mode needs one at least. A match keeps the list it started with.</div></div></div>`
      + `<div class="panel cr-sec" style="--i:1"><div class="mm-list">${rows}</div><div class="mm-foot"><span class="err mm-err"></span>`
      + `<button class="btn dark" data-act="mdef">Defaults</button><button class="btn dark" data-act="mundo"${dirty ? '' : ' disabled'}>Undo changes</button><button class="btn" data-act="msave"${dirty ? '' : ' disabled'}>Save</button></div></div>`;
  }
  /** the page as pend is now, without drawing it again (their ask, 2026-12-18: a map picked or let go "refreshed the
      page"): each map lit or not, each mode's count, Undo changes and Save */
  function showModes() {
    for (const row of $$('.mm-row')) {
      const k = row.dataset.mode, on = pend[k] || [];
      for (const b of row.querySelectorAll('.mm-map')) {
        const lit = on.includes(b.dataset.map);
        b.classList.toggle('on', lit);
        b.title = `${lit ? 'In' : 'Not in'} ${modeName(k)}`;
      }
      const n = row.querySelector('.mm-mode span');
      if (n) n.textContent = `${modePlayers(k)} · ${on.length} map${on.length === 1 ? '' : 's'}`;
    }
    for (const a of $$('[data-act="mundo"], [data-act="msave"]')) a.disabled = !dirty;
    const err = $('.mm-err');
    if (err && !mm.modes.some(k => !(pend[k] || []).length)) err.textContent = '';
  }
  async function saveModes(btn) {
    const empty = mm.modes.filter(k => !(pend[k] || []).length);
    if (empty.length) { $('.mm-err').textContent = `Pick a map for ${empty.map(modeName).join(', ')}.`; return; }
    btn.disabled = true;
    const r = await call('modemapsset', { m: pend });
    if (!said(r, 'Saved: the next matches vote on these maps.')) { btn.disabled = false; return; }
    mm.m = r.m; dirty = false; showModes();
  }

  // ---------------------------------------------------------------- the page
  document.addEventListener('click', e => {
    const t = e.target;
    const ma = t.closest && t.closest('[data-mact]');
    if (ma) { mact(ma.dataset.mact, ma.parentElement.dataset.id); return; }
    if (!(t.closest && t.closest('.cr-menu'))) closeMenu();
    const a = t.closest && t.closest('[data-act]');
    if (a) {
      const k = a.dataset.act, cardEl = a.closest('.cr-card'), id = cardEl && cardEl.dataset.id;
      if (k === 'new') newMap();
      else if (k === 'edit') mact('edit', id);
      else if (k === 'menu') { e.stopPropagation(); menu(a, id); }
      else if (k === 'mdef') { for (const m of mm.modes) pend[m] = (mm.def[m] || allMaps().map(x => x.id)).slice(); dirty = true; showModes(); }
      else if (k === 'mundo') { for (const m of mm.modes) pend[m] = ((mm.m && mm.m[m]) || mm.def[m] || allMaps().map(x => x.id)).slice(); dirty = false; showModes(); }
      else if (k === 'msave') saveModes(a);
      return;
    }
    const mb = t.closest && t.closest('.mm-map');
    if (mb) {
      const l = pend[mb.dataset.mode], j = l.indexOf(mb.dataset.map);
      if (j >= 0) l.splice(j, 1);
      else { const order = allMaps().map(m => m.id); l.push(mb.dataset.map); l.sort((x, y) => order.indexOf(x) - order.indexOf(y)); }   // (in the maps' own order)
      dirty = true;
      showModes();
    }
  });
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  return (async () => {
    title(tab === 'modes' ? 'Maps for Each Mode' : 'Create');
    const me = await ensureWho();
    if (!me) { needLogin('Create is for the Owner and admins: log in first.'); return; }
    if (!me.role) { refuse('Making and editing maps is for the Owner and admins.'); return; }
    shell(tab === 'modes' ? 'modes' : 'maps', '<div class="spin"></div>');
    if (tab === 'modes') await modes(true);
    else {
      await maps(true);
      // (who's editing, the pictures: fresh every 15 s while the page is in view, and when it comes back into view)
      clearInterval(timer);
      timer = setInterval(() => { if (!document.hidden && !$('.mod') && !$('.cr-menu')) maps(); }, 15000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('.mod')) maps(); });
    }
  })();
};

const CREATE_CSS = `
  main.wide { max-width: 1240px; }
  .cr { display: grid; grid-template-columns: 220px 1fr; gap: 16px; align-items: start; }
  .cr-side { position: sticky; top: 76px; display: grid; gap: 4px; padding: 12px; }
  .cr-hub { padding: 4px 8px 10px; font: 800 13px Montserrat, sans-serif; letter-spacing: .6px; text-transform: uppercase; color: var(--fg2); }
  .cr-nav { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 6px; text-decoration: none; font-weight: 800; text-shadow: var(--ts);
    transition: background .15s var(--sine); }
  .cr-nav:hover { background: var(--hover); } .cr-nav.on { background: var(--sel); box-shadow: inset 3px 0 0 rgb(85,255,127); }
  .ci { width: 20px; height: 20px; fill: currentColor; flex: none; }
  .cr-note { margin-top: 10px; padding: 10px 8px 2px; border-top: 1px solid var(--rule); font-size: 12px; line-height: 1.45; color: var(--fg3); }
  .cr-main { display: grid; gap: 16px; min-width: 0; }
  .cr-top { display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
  .cr-top .btn .ci { width: 20px; height: 20px; }
  .cr-sec h2 .c { font-weight: 600; }
  .cr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; }
  .cr-card { position: relative; display: grid; grid-template-rows: auto 1fr; border-radius: 8px; overflow: hidden; background: var(--well); animation: pop .3s var(--back) backwards;
    animation-delay: calc(var(--i, 0) * 30ms); transition: background .15s var(--sine); }
  .cr-card:hover { background: var(--sel); }
  .cr-pic { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; padding: 0; border: 0; background: rgba(0,0,0,.35); cursor: pointer; overflow: hidden; }
  .cr-pic img { display: block; width: 100%; height: 100%; object-fit: cover; transition: scale .3s var(--sine); }
  .cr-card:hover .cr-pic img { scale: 1.04; }
  .cr-ph { width: 100%; height: 100%; display: grid; place-items: center; background: linear-gradient(135deg, rgba(76,174,255,.25), rgba(85,255,127,.15)); }
  .cr-ph svg { width: 54px; height: 54px; fill: rgba(255,255,255,.4); }
  .cr-st { position: absolute; left: 8px; top: 8px; padding: 3px 9px; border-radius: 999px; font: 800 11px Montserrat, sans-serif; color: #fff; text-shadow: var(--outline); background: rgba(0,0,0,.6); }
  .cr-st.pub { background: rgba(46,190,96,.85); } .cr-st.draft { background: rgba(230,160,30,.85); }
  .cr-in { display: grid; align-content: start; gap: 3px; padding: 10px 40px 12px 12px; min-width: 0; }
  .cr-in b { font: 800 16px Montserrat, sans-serif; text-shadow: var(--ts); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cr-by { font-size: 12px; color: var(--fg2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cr-ed { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; color: var(--ink-green); }
  .cr-ed::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: rgb(85,255,127); box-shadow: 0 0 6px rgb(85,255,127); animation: crBlink 1.6s ease-in-out infinite; }
  @keyframes crBlink { 50% { opacity: .35; } }
  .cr-dots { position: absolute; right: 6px; bottom: 8px; width: 32px; height: 32px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 6px; background: transparent;
    color: var(--fg); cursor: pointer; transition: background .15s var(--sine); }
  .cr-dots:hover { background: var(--hover); }
  .cr-menu { position: fixed; z-index: 35; min-width: 210px; display: grid; gap: 2px; padding: 6px; border-radius: 8px; border: 2px solid var(--line); background: var(--nav);
    box-shadow: var(--glow); backdrop-filter: blur(12px); animation: drop .18s var(--back); transform-origin: top right; }
  .cr-menu button { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--fg);
    font: 700 13px Montserrat, sans-serif; text-align: left; cursor: pointer; text-shadow: var(--ts); }
  .cr-menu button:hover { background: var(--sel); }
  .cr-menu button.no { color: var(--ink-red); }
  .cr-menu .ci { width: 18px; height: 18px; }
  .cr-hl { max-height: 420px; overflow-y: auto; display: grid; gap: 2px; }
  .cr-he { display: flex; gap: 10px; padding: 8px 6px; border-radius: 6px; font-size: 13px; }
  .cr-he + .cr-he { border-top: 1px solid var(--rule); }
  .cr-he > i { flex: none; width: 10px; height: 10px; margin-top: 4px; border-radius: 50%; background: var(--fg3); }
  .cr-he.edit > i { background: rgb(76,174,255); } .cr-he.pub > i { background: rgb(85,255,127); box-shadow: 0 0 6px rgb(85,255,127); }
  .cr-he.unpub > i { background: rgb(255,85,127); } .cr-he.new > i { background: rgb(255,200,60); }
  .cr-he span { font-size: 11px; color: var(--fg3); }
  .cr-he > div { flex: 1; min-width: 0; }
  .cr-he.restore > i { background: rgb(192,132,252); box-shadow: 0 0 6px rgb(192,132,252); } .cr-he.orig > i { background: rgb(255,255,255); box-shadow: 0 0 6px rgba(255,255,255,.8); }
  .cr-rs { flex: none; align-self: center; height: 28px; padding: 0 10px; border: 2px solid var(--line); border-radius: 7px; background: var(--well); color: var(--fg);
    font: 800 12px Montserrat, sans-serif; cursor: pointer; text-shadow: var(--ts); transition: background .12s var(--sine); }
  .cr-rs:hover { background: var(--sel); }
  main.calm .cr-card, main.calm .mm-row { animation: none; }      /* (drawn again: they don't come in again, site.js calm) */
  .mm-list { display: grid; gap: 10px; }
  .mm-row { display: grid; grid-template-columns: 150px 1fr; align-items: center; gap: 12px; padding: 10px; border-radius: 8px; background: var(--well); animation: pop .3s var(--back) backwards;
    animation-delay: calc(var(--i, 0) * 30ms); }
  .mm-mode b { display: block; font: 800 22px Montserrat, sans-serif; text-shadow: var(--ts); }
  .mm-mode span { font-size: 12px; color: var(--fg2); }
  .mm-maps { display: flex; flex-wrap: wrap; gap: 8px; }
  .mm-map { position: relative; width: 140px; aspect-ratio: 16 / 9; padding: 0; overflow: hidden; border-radius: 8px; border: 2px solid var(--line); background: #000; cursor: pointer;
    filter: grayscale(.85) brightness(.6); transition: filter .15s var(--sine), border-color .15s var(--sine), scale .1s var(--sine); }
  .mm-map:hover { filter: grayscale(.5) brightness(.85); } .mm-map:active { scale: .95; }
  .mm-map.on { filter: none; border-color: rgb(85,255,127); }
  .mm-map img, .mm-map .cr-ph { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .mm-nm { position: absolute; left: 7px; bottom: 5px; font: 800 14px Montserrat, sans-serif; color: #fff; text-shadow: var(--outline); }
  .mm-tick { position: absolute; left: 6px; top: 5px; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; background: rgb(85,255,127);
    scale: 0; transition: scale .2s var(--back); }
  .mm-map.on .mm-tick { scale: 1; }
  .mm-tick svg { width: 17px; height: 17px; fill: #0b2a14; }
  .mm-foot { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
  .mm-err { flex: 1; min-height: 0; }
  @media (max-width: 820px) { .cr { grid-template-columns: 1fr; } .cr-side { position: static; grid-auto-flow: column; overflow-x: auto; } .cr-note, .cr-hub { display: none; }
    .mm-row { grid-template-columns: 1fr; } }
`;
