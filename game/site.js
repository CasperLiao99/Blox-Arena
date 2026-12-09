/* =====================================================================
   site.js — the game's website (server.js SITE): /home, /profile/<name>,
   /friends (/requests, /blocked), /private-server, /account, /login.
   Roblox's pages for this game (their ask, 2026-12-09), in the game's
   own look: grey glass panels with the light line, a soft black glow,
   Montserrat, green for doing, pink for taking away, quick pops. The
   game's View Profile and its private server's gear open these (they
   showed a white page: this file was missing).
   It runs alone on its page (none of the game's scripts are there) and
   talks to the same /api as the game, with the same login: its token in
   this browser (localStorage; or this tab only, which a tab the game
   opens gets a copy of).
   ===================================================================== */
'use strict';
(() => {
  const TITLE = 'BLOX ARENA';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const col = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const num = n => (Number.isFinite(+n) ? (+n).toLocaleString('en-US') : '0');

  // ---------------------------------------------------------------- the login (the game's: account.js)
  const tok = {
    get() { try { return localStorage.getItem('bloxarena.token') || sessionStorage.getItem('bloxarena.token'); } catch (e) { return null; } },
    set(t, keep) {
      try { localStorage.removeItem('bloxarena.token'); sessionStorage.removeItem('bloxarena.token'); (keep ? localStorage : sessionStorage).setItem('bloxarena.token', t); } catch (e) { /* ignore */ }
    },
    drop() { try { localStorage.removeItem('bloxarena.token'); sessionStorage.removeItem('bloxarena.token'); } catch (e) { /* ignore */ } }
  };
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
  /** who's logged in here, as the game last kept it ({name, dn, id, dnNext}); null: nobody */
  function who() {
    if (!tok.get()) return null;
    try { const w = JSON.parse(lsGet('bloxarena.who') || 'null'); return w && typeof w.name === 'string' ? w : null; } catch (e) { return null; }
  }
  const setWho = r => lsSet('bloxarena.who', JSON.stringify({ name: String(r.name), dn: String(r.dn || r.name), id: +r.id || null, dnNext: +r.dnNext || 0 }));

  /** POST /api/<name> with the login: its answer. out: the login is over (the page asks for it again) */
  async function call(name, body) {
    try {
      const r = await fetch('/api/' + name, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ token: tok.get() || undefined }, body || {})) });
      const j = await r.json().catch(() => null);
      if (j && typeof j === 'object') {
        if (r.status === 401 && name !== 'login' && name !== 'pass') j.out = true;
        return j;
      }
      return { ok: false, error: r.status >= 500 ? 'The game server had a problem: try again in a moment.' : 'That didn\'t work.' };
    } catch (e) { return { ok: false, error: 'Couldn\'t reach the game server: check your connection.' }; }
  }

  // ---------------------------------------------------------------- the look
  const CSS = `
  :root { --sine: cubic-bezier(0.61, 1, 0.88, 1); --back: cubic-bezier(0.34, 1.56, 0.64, 1); --glow: 0 0 22px 6px rgba(0,0,0,.35);
    --line: rgb(195,195,195); --outline: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 6px rgba(0,0,0,.5);
    --green: rgba(85,255,127,.5); --pink: rgba(255,85,127,.55); --blue: rgba(76,174,255,.5); --orange: rgba(255,170,60,.55); }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body { font: 600 14px Montserrat, system-ui, sans-serif; color: #fff; background: #10131a; overflow-y: scroll; }
  body::before { content: ''; position: fixed; inset: 0; z-index: -1; background: radial-gradient(1200px 600px at 50% -10%, #2f3a50, transparent 70%),
    radial-gradient(900px 500px at 100% 100%, #1d2a2a, transparent 70%), linear-gradient(#161a23, #0d1016); }
  a { color: inherit; }
  .t { text-shadow: var(--outline); }
  /* top bar */
  .nav { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 18px; height: 58px; padding: 0 22px; background: rgba(30,30,30,.72);
    border-bottom: 2px solid var(--line); box-shadow: var(--glow); backdrop-filter: blur(8px); }
  .logo { font: 800 20px Montserrat, sans-serif; letter-spacing: 1px; text-decoration: none; text-shadow: var(--outline); white-space: nowrap; }
  .logo b { color: rgb(85,255,127); }
  .nav nav { display: flex; gap: 4px; flex: 1; min-width: 0; overflow-x: auto; }
  .nav nav a { padding: 8px 12px; border-radius: 6px; text-decoration: none; font-weight: 700; white-space: nowrap; text-shadow: var(--outline);
    transition: background .15s var(--sine); }
  .nav nav a:hover { background: rgba(255,255,255,.1); }
  .nav nav a.on { background: rgba(255,255,255,.18); }
  .nav-r { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
  .nav-r .me { display: flex; align-items: center; gap: 8px; text-decoration: none; font-weight: 700; text-shadow: var(--outline); }
  .nav-r .me .av { width: 32px; height: 32px; }
  main { max-width: 1000px; margin: 0 auto; padding: 26px 20px 60px; display: grid; gap: 16px; }
  /* panels, as the game's */
  .panel { background: rgba(60,60,60,.5); border: 2px solid var(--line); border-radius: 6px; box-shadow: var(--glow); padding: 16px 18px; backdrop-filter: blur(6px);
    animation: pop .3s var(--back) backwards; animation-delay: calc(var(--i, 0) * 40ms); }
  @keyframes pop { from { scale: .9; opacity: 0; } to { scale: 1; opacity: 1; } }
  main.calm .panel, main.calm .li { animation: none; }
  h1 { font: 800 30px/1.15 Montserrat, sans-serif; margin: 0; text-shadow: var(--outline); overflow-wrap: anywhere; }
  h2 { font: 800 18px Montserrat, sans-serif; margin: 0 0 12px; text-shadow: var(--outline); display: flex; align-items: center; gap: 8px; }
  h2 .c { font-size: 13px; color: rgba(255,255,255,.7); font-weight: 700; }
  .sub { color: rgba(255,255,255,.72); font-weight: 600; text-shadow: var(--outline); }
  .muted { color: rgba(255,255,255,.6); }
  /* buttons: green, a soft press (shrink and a white flash) */
  .btn { position: relative; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 2px solid var(--line);
    border-radius: 6px; padding: 8px 16px; font: 800 13px Montserrat, sans-serif; letter-spacing: .3px; color: #fff; text-shadow: var(--outline);
    background: var(--green); box-shadow: var(--glow); cursor: pointer; text-decoration: none; white-space: nowrap;
    transition: scale .1s var(--sine), filter .2s var(--sine), background .15s var(--sine); }
  .btn:hover { filter: brightness(1.12); }
  .btn:active { scale: .94; }
  .btn::after { content: ''; position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; transition: opacity .35s var(--sine); }
  .btn:active::after { opacity: .5; transition: none; }
  .btn.dark { background: rgba(0,0,0,.6); } .btn.pink { background: var(--pink); } .btn.blue { background: var(--blue); } .btn.orange { background: var(--orange); }
  .btn.big { padding: 12px 26px; font-size: 16px; }
  .btn.sm { padding: 5px 10px; font-size: 12px; }
  .btn:disabled { opacity: .45; cursor: default; filter: grayscale(.4); }
  .btn:disabled:active { scale: 1; } .btn:disabled::after { display: none; }
  .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .grow { flex: 1; min-width: 0; }
  input[type=text], input[type=password] { width: 100%; padding: 10px 12px; border-radius: 6px; border: 2px solid var(--line); background: rgba(0,0,0,.45);
    color: #fff; font: 700 14px Montserrat, sans-serif; outline: none; transition: border-color .15s var(--sine), background .15s var(--sine); }
  input:focus { border-color: rgb(85,255,127); background: rgba(0,0,0,.6); }
  textarea { width: 100%; min-height: 96px; resize: vertical; padding: 10px 12px; border-radius: 6px; border: 2px solid var(--line); background: rgba(0,0,0,.45);
    color: #fff; font: 600 14px/1.45 Montserrat, sans-serif; outline: none; }
  label.f { display: grid; gap: 6px; font-weight: 700; text-shadow: var(--outline); }
  .err { color: rgb(255,120,150); font-weight: 700; text-shadow: var(--outline); min-height: 18px; }
  /* a switch (Allow Joining, Friends Allowed) */
  .sw { position: relative; width: 52px; height: 28px; border-radius: 999px; border: 2px solid var(--line); background: rgba(0,0,0,.6); cursor: pointer; flex: none;
    transition: background .2s var(--sine); }
  .sw::before { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.6);
    transition: translate .25s var(--back); }
  .sw.on { background: rgba(85,255,127,.6); } .sw.on::before { translate: 24px 0; }
  .sw:disabled { opacity: .5; cursor: default; }
  .opt { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid rgba(255,255,255,.12); }
  .opt:first-of-type { border-top: 0; }
  .opt b { display: block; text-shadow: var(--outline); } .opt span { color: rgba(255,255,255,.65); font-size: 12px; }
  /* avatars */
  .av { width: 46px; height: 46px; border-radius: 6px; background: radial-gradient(circle at 50% 35%, rgba(255,255,255,.18), rgba(0,0,0,.45)); border: 2px solid var(--line);
    flex: none; object-fit: cover; display: block; }
  .av svg { width: 100%; height: 100%; display: block; }
  .body { width: 200px; height: 300px; border-radius: 6px; border: 2px solid var(--line); background: radial-gradient(circle at 50% 40%, rgba(255,255,255,.16), rgba(0,0,0,.45));
    flex: none; display: block; object-fit: contain; }
  /* the profile */
  .prof { display: flex; gap: 22px; align-items: flex-start; flex-wrap: wrap; }
  .prof .info { flex: 1; min-width: 240px; display: grid; gap: 10px; }
  .tags { display: flex; gap: 6px; flex-wrap: wrap; }
  .tag { padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,.5); font: 800 11px Montserrat, sans-serif; letter-spacing: .4px; text-shadow: var(--outline); }
  .tag.lv { background: rgba(110,228,255,.35); } .tag.prem { background: rgba(255,194,61,.45); } .tag.on { background: rgba(85,255,127,.4); }
  .about { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
  .stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
  .stat { background: rgba(0,0,0,.35); border-radius: 6px; padding: 10px 12px; }
  .stat b { display: block; font: 800 22px Montserrat, sans-serif; text-shadow: var(--outline); }
  .stat span { color: rgba(255,255,255,.7); font-size: 12px; font-weight: 700; }
  .fgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
  .fcell { display: grid; justify-items: center; gap: 6px; text-decoration: none; padding: 8px 4px; border-radius: 6px; transition: background .15s var(--sine); min-width: 0; }
  .fcell:hover { background: rgba(255,255,255,.08); }
  .fcell .av { width: 72px; height: 72px; }
  .fcell span { font-weight: 700; font-size: 12px; text-shadow: var(--outline); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; font-weight: 700; }
  .meta span:nth-child(odd) { color: rgba(255,255,255,.65); }
  /* lists (friends, requests, members) */
  .list { display: grid; gap: 8px; }
  .li { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 6px; background: rgba(0,0,0,.3); animation: pop .25s var(--back) backwards;
    animation-delay: calc(var(--i, 0) * 25ms); }
  .li .nm { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .li .nm a { font-weight: 800; text-decoration: none; text-shadow: var(--outline); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .li .nm a:hover { text-decoration: underline; }
  .li .nm span { font-size: 12px; color: rgba(255,255,255,.68); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .li .nm span.on { color: rgb(85,255,127); }
  .empty { padding: 18px; text-align: center; color: rgba(255,255,255,.6); font-weight: 700; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .tabs a { padding: 8px 14px; border-radius: 6px; border: 2px solid transparent; background: rgba(0,0,0,.45); text-decoration: none; font-weight: 800; text-shadow: var(--outline);
    transition: background .15s var(--sine), border-color .15s var(--sine); }
  .tabs a:hover { background: rgba(0,0,0,.6); }
  .tabs a.on { border-color: var(--line); background: var(--green); }
  .dot { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; margin-left: 6px; border-radius: 999px; background: rgb(255,85,127);
    font: 800 11px Montserrat, sans-serif; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
  .card { display: grid; gap: 6px; text-decoration: none; padding: 16px; transition: filter .15s var(--sine), scale .1s var(--sine); }
  .card:hover { filter: brightness(1.15); } .card:active { scale: .97; }
  .card b { font: 800 17px Montserrat, sans-serif; text-shadow: var(--outline); }
  .card span { color: rgba(255,255,255,.72); font-size: 13px; }
  .card.green { background: rgba(85,255,127,.3); }
  .hero { text-align: center; padding: 40px 20px; display: grid; gap: 12px; justify-items: center; }
  .hero h1 { font-size: 46px; letter-spacing: 2px; }
  .login { max-width: 400px; width: 100%; margin: 30px auto 0; display: grid; gap: 14px; }
  .chk { display: flex; align-items: center; gap: 8px; font-weight: 700; cursor: pointer; text-shadow: var(--outline); }
  .chk input { width: 18px; height: 18px; accent-color: rgb(85,255,127); }
  .link { display: flex; gap: 8px; }
  .link input { font-size: 12px; }
  /* a note that comes and goes (saved, didn't work) */
  #toast { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; z-index: 20; padding: 10px 18px; border-radius: 6px; background: rgba(0,0,0,.78); border: 2px solid var(--line);
    box-shadow: var(--glow); font-weight: 800; text-shadow: var(--outline); pointer-events: none; opacity: 0; scale: .9; transition: opacity .2s var(--sine), scale .3s var(--back); }
  #toast.on { opacity: 1; scale: 1; } #toast.bad { border-color: rgb(255,85,127); }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid rgba(255,255,255,.25); border-top-color: #fff; animation: spin .8s linear infinite; margin: 30px auto; }
  @keyframes spin { to { rotate: 360deg; } }
  @media (max-width: 720px) { .nav { gap: 10px; padding: 0 10px; } .logo { font-size: 16px; } .nav-r .me span { display: none; } h1 { font-size: 24px; } .body { width: 150px; height: 225px; } }
  `;

  // ---------------------------------------------------------------- bits
  /** an avatar drawn from its colours (no picture uploaded yet, or it didn't load) */
  function drawAvatar(c, body) {
    c = c || {};
    const sk = col(c.skin, '#f5cd30'), sh = col(c.shirt, '#2f6fdb'), pa = col(c.pants, '#2b3445');
    const face = (x, y, s) => `<circle cx="${x - 5 * s}" cy="${y}" r="${2.2 * s}" fill="#1b1b1b"/><circle cx="${x + 5 * s}" cy="${y}" r="${2.2 * s}" fill="#1b1b1b"/>`
      + `<path d="M${x - 6 * s} ${y + 7 * s}q${6 * s} ${5 * s} ${12 * s} 0" stroke="#1b1b1b" stroke-width="${2 * s}" fill="none" stroke-linecap="round"/>`;
    if (!body) return `<svg viewBox="0 0 64 64"><rect x="8" y="46" width="48" height="22" rx="6" fill="${sh}"/><rect x="17" y="9" width="30" height="31" rx="8" fill="${sk}"/>${face(32, 23, 1)}</svg>`;
    return `<svg viewBox="0 0 100 150"><rect x="33" y="14" width="34" height="32" rx="8" fill="${sk}"/>${face(50, 28, 1.1)}`
      + `<rect x="28" y="48" width="44" height="46" rx="5" fill="${sh}"/><rect x="12" y="49" width="14" height="44" rx="5" fill="${sk}"/><rect x="74" y="49" width="14" height="44" rx="5" fill="${sk}"/>`
      + `<rect x="12" y="49" width="14" height="18" rx="5" fill="${sh}"/><rect x="74" y="49" width="14" height="18" rx="5" fill="${sh}"/>`
      + `<rect x="29" y="96" width="20" height="44" rx="5" fill="${pa}"/><rect x="51" y="96" width="20" height="44" rx="5" fill="${pa}"/></svg>`;
  }
  /** their picture (the game uploads it: Social.sendPic), or one drawn from their colours */
  function avatar(card, body, cls) {
    const k = card && card.n ? String(card.n).toLowerCase() : '';
    const drawn = drawAvatar(card && card.c, body);
    if (!k || !(card.pic > 0)) return `<div class="${cls || (body ? 'body' : 'av')}">${drawn}</div>`;
    return `<img class="${cls || (body ? 'body' : 'av')}" alt="" src="/pic/${encodeURIComponent(k)}/${body ? 'body' : 'head'}.png?v=${+card.pic}" data-fb="${body ? 1 : 0}">`;
  }
  /** a picture that didn't load: the drawn one instead */
  function fallbacks(el, cards) {
    $$('img[data-fb]', el).forEach(img => {
      img.onerror = () => {
        const n = decodeURIComponent((img.getAttribute('src').split('/')[2] || ''));
        const c = cards && cards.find(x => String(x.n).toLowerCase() === n);
        const d = document.createElement('div');
        d.className = img.className;
        d.innerHTML = drawAvatar(c && c.c, img.dataset.fb === '1');
        img.replaceWith(d);
      };
    });
  }
  const profUrl = n => '/profile/' + encodeURIComponent(n);
  const nameOf = c => c.dn || c.n;
  function date(ms) { return ms ? new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'; }
  function ago(ms) {
    if (!ms) return 'a while ago';
    const s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 90) return 'just now';
    const u = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
    let i = 0;
    while (i < u.length - 1 && s >= u[i + 1][0]) i++;
    const n = Math.floor(s / u[i][0]);
    return `${n} ${u[i][1]}${n === 1 ? '' : 's'} ago`;
  }
  /** where a friend is ({r, ps, psn, st, n} from the server; null: offline) */
  function where(on) {
    if (!on) return 'Offline';
    const st = on.st === 'match' ? 'In a match' : on.st === 'spec' ? 'Watching a match' : on.st === 'range' ? 'In the Shooting Range' : 'In the lobby';
    if (!on.r) return 'Online';
    return st + (on.ps ? ' · a private server' : ' · Server ' + on.r);
  }
  let toastT = 0;
  function toast(text, bad) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.toggle('bad', !!bad);
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }
  /** what an answer says: ok, or why not (logged out: off to log in) */
  function said(r, okText) {
    if (r.out) { goLogin(); return false; }
    if (!r.ok) { toast(r.error || 'That didn\'t work.', true); return false; }
    if (okText) toast(okText);
    return true;
  }
  function goLogin() { location.href = '/login?next=' + encodeURIComponent(location.pathname); }
  /** a button that's busy while fn runs */
  function busy(btn, fn) {
    return async e => {
      if (e) e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true;
      try { await fn(); } finally { if (btn.isConnected) btn.disabled = false; }
    };
  }
  /** a click that asks first: the label changes, a second click within 3 s does it */
  function twice(btn, ask, fn) {
    let armed = 0;
    const label = btn.innerHTML;
    btn.onclick = busy(btn, async () => {
      if (Date.now() > armed) { armed = Date.now() + 3000; btn.textContent = ask; setTimeout(() => { if (Date.now() > armed && btn.isConnected) btn.innerHTML = label; }, 3100); return; }
      armed = 0;
      await fn();
    });
  }
  /** into the game in this tab, to a private server (by its owner) */
  function joinPs(owner) {
    try { sessionStorage.setItem('wr-ps', JSON.stringify({ own: owner })); } catch (e) { /* ignore */ }
    location.href = '/';
  }

  // ---------------------------------------------------------------- the page
  const page = () => $('#page');
  let active = '';
  /** the top bar: the pages, PLAY, and you (or LOG IN) */
  function nav() {
    const me = who();
    const link = (href, label, k) => `<a href="${href}"${k === active ? ' class="on"' : ''}>${label}</a>`;
    // (your picture without ?v: the server doesn't keep that one long, so a new look shows)
    const pic = me ? `<img class="av" alt="" src="/pic/${encodeURIComponent(me.name.toLowerCase())}/head.png" data-fb="0">` : '';
    $('#nav').innerHTML = `<a class="logo" href="/home">BLOX <b>ARENA</b></a><nav>`
      + link('/home', 'Home', 'home') + (me ? link(profUrl(me.name), 'Profile', 'me') : '') + link('/friends', 'Friends', 'friends')
      + link('/private-server', 'Private Server', 'ps') + link('/account', 'Account', 'account') + `</nav><div class="nav-r">`
      + `<a class="btn" href="/">PLAY</a>`
      + (me ? `<a class="me" href="${profUrl(me.name)}">${pic}<span>${esc(me.dn || me.name)}</span></a>`
        : (active === 'login' ? '' : `<a class="btn dark" href="/login?next=${encodeURIComponent(location.pathname)}">LOG IN</a>`));
    fallbacks($('#nav'));
  }
  function frame() {
    $('#site').innerHTML = `<header class="nav" id="nav"></header><main id="page"><div class="spin"></div></main><div id="toast"></div>`;
    nav();
  }
  /** who you are, for a page that needs it: a login this browser has but the game never noted
      down (bloxarena.who) is asked of the server once */
  async function ensureWho() {
    if (!tok.get()) return null;
    const w = who();
    if (w && w.name) return w;
    const r = await call('acct');
    if (r.ok && r.card) { setWho({ name: r.card.n, dn: r.card.dn, id: r.card.id }); nav(); return who(); }
    if (r.out) tok.drop();
    return null;
  }
  function title(t) { document.title = t ? t + ' · ' + TITLE : TITLE; }
  /** a page that needs you logged in: the login form instead */
  function needLogin(text) {
    page().innerHTML = `<div class="panel hero"><h1>Log in first</h1><div class="sub">${esc(text || 'This page is for your account.')}</div>`
      + `<a class="btn big" href="/login?next=${encodeURIComponent(location.pathname)}">LOG IN</a></div>`;
  }

  // ---------------------------------------------------------------- /home
  async function home() {
    title('Home');
    const me = await ensureWho();
    if (!me) {
      page().innerHTML = `<div class="panel hero"><h1>${TITLE}</h1><div class="sub">Rounds of 1v1 to FFA, right in your browser.</div>`
        + `<div class="row" style="justify-content:center"><a class="btn big" href="/">PLAY</a><a class="btn big dark" href="/login?next=/home">LOG IN</a></div>`
        + `<div class="muted">New here? Make an account in the game: it keeps your stats, friends and private server.</div></div>`;
      return;
    }
    const r = await call('friends');
    if (r.out) { tok.drop(); nav(); return home(); }
    const f = r.ok ? r.f : [], on = f.filter(x => x.on), reqs = r.ok ? r.i.length : 0;
    page().innerHTML = `<div class="panel"><div class="row"><div class="grow"><h1>Hello, ${esc(me.dn || me.name)}!</h1><div class="sub">@${esc(me.name)}</div></div>`
      + `<a class="btn big" href="/">PLAY</a></div></div>`
      + `<div class="cards">`
      + `<a class="panel card" style="--i:1" href="${profUrl(me.name)}"><b>Profile</b><span>What everyone sees of you</span></a>`
      + `<a class="panel card" style="--i:2" href="/friends"><b>Friends${reqs ? `<span class="dot">${reqs}</span>` : ''}</b><span>${f.length} friend${f.length === 1 ? '' : 's'} · ${on.length} online</span></a>`
      + `<a class="panel card" style="--i:3" href="/private-server"><b>Private Server</b><span>${r.ok && r.ps ? esc(r.ps.name) + (r.ps.on ? '' : ' (closed)') : 'Free: only who you choose'}</span></a>`
      + `<a class="panel card" style="--i:4" href="/account"><b>Account</b><span>Display name, password, privacy</span></a></div>`
      + `<div class="panel" style="--i:5"><h2>Friends Online <span class="c">${on.length}</span></h2>`
      + (on.length ? `<div class="list">${on.map((c, i) => friendRow(c, i, true)).join('')}</div>` : '<div class="empty">None of your friends are playing right now.</div>') + '</div>';
    fallbacks(page(), f);
  }
  /** a friend in a list: their picture, name, where they are; Join */
  function friendRow(c, i, joinOnly) {
    const here = c.on && c.on.r;
    return `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n)}">${esc(nameOf(c))}</a>`
      + `<span${c.on ? ' class="on"' : ''}>@${esc(c.n)} · ${esc(where(c.on))}</span></div>`
      + (here ? `<a class="btn sm" href="/?join=${encodeURIComponent(c.n)}">JOIN</a>` : '')
      + (joinOnly ? '' : `<button class="btn sm dark" data-unf="${esc(c.n)}">UNFRIEND</button>`) + '</div>';
  }

  // ---------------------------------------------------------------- /login
  function login() {
    title('Log In');
    const next = new URLSearchParams(location.search).get('next');
    const back = next && /^\/[\w\-/]*$/.test(next) && !next.startsWith('/login') ? next : '/home';
    page().innerHTML = `<form class="panel login" autocomplete="on"><h1>Log In</h1>`
      + `<label class="f">Username<input type="text" name="u" maxlength="20" autocomplete="username" value="${esc(lsGet('bloxarena.last') || '')}"></label>`
      + `<label class="f">Password<input type="password" name="p" maxlength="200" autocomplete="current-password"></label>`
      + `<label class="chk"><input type="checkbox" name="k" checked> Keep me logged in</label>`
      + `<div class="err"></div><button class="btn big" type="submit">LOG IN</button>`
      + `<div class="muted">No account yet? Make one in the game: <a href="/">play</a>.</div></form>`;
    const f = $('form', page()), btn = $('button', f);
    (f.u.value ? f.p : f.u).focus();
    f.onsubmit = busy(btn, async () => {
      $('.err', f).textContent = '';
      const r = await call('login', { name: f.u.value.trim(), pass: f.p.value });
      if (!r.ok || !r.token) { $('.err', f).textContent = r.error || 'That didn\'t work.'; return; }
      tok.set(r.token, f.k.checked);
      setWho(r);
      lsSet('bloxarena.last', r.name);
      location.href = back;
    });
  }

  // ---------------------------------------------------------------- /profile/<name>
  async function profile(name) {
    title(name);
    const r = await call('profile', { name });
    if (!r.ok) {
      page().innerHTML = `<div class="panel hero"><h1>Not found</h1><div class="sub">${esc(r.error || 'No player has that username.')}</div><a class="btn" href="/home">HOME</a></div>`;
      return;
    }
    const c = r.card, rel = r.rel, self = rel === 'self';
    title(nameOf(c));
    if (self) setWho({ name: c.n, dn: c.dn, id: c.id, dnNext: (who() || {}).dnNext });
    const online = r.on !== undefined ? (r.on ? `<span class="tag on">${esc(where(r.on).toUpperCase())}</span>` : `<span class="tag">OFFLINE</span>`) : '';
    page().innerHTML = `<div class="panel prof">${avatar(c, true)}<div class="info">`
      + `<div><h1>${esc(nameOf(c))}</h1><div class="sub">@${esc(c.n)}</div></div>`
      + `<div class="tags"><span class="tag lv">LEVEL ${num(c.lv)}</span>${c.prem ? '<span class="tag prem">PREMIUM</span>' : ''}${online}</div>`
      + `<div class="meta"><span>Friends</span><span>${num(r.nf)}</span><span>Joined</span><span>${date(c.at)}</span>`
      + `<span>User ID</span><span>${num(c.id)}</span>${r.on === undefined || !r.on ? `<span>Last online</span><span>${c.seen ? ago(c.seen) : '—'}</span>` : ''}</div>`
      + `<div class="row" id="acts"></div></div></div>`
      + `<div class="panel" style="--i:1"><h2>About</h2><div id="about"></div></div>`
      + `<div class="panel" style="--i:2"><h2>Stats</h2><div class="stats">`
      + [[c.w, 'Wins'], [c.k, 'Eliminations'], [c.m, 'Matches'], [c.sk, 'Win streak'], [c.bs, 'Best streak'], [c.wn, 'Wraps']]
        .map(([v, l]) => `<div class="stat"><b>${num(v)}</b><span>${l}</span></div>`).join('') + `</div></div>`
      + `<div class="panel" style="--i:3"><h2>Friends <span class="c">${num(r.nf)}</span></h2>`
      + (r.fr.length ? `<div class="fgrid">${r.fr.map(f => `<a class="fcell" href="${profUrl(f.n)}">${avatar(f)}<span>${esc(nameOf(f))}</span></a>`).join('')}</div>`
        : `<div class="empty">${self ? 'No friends yet: find people in the game\'s player list.' : 'No friends yet.'}</div>`) + `</div>`;
    fallbacks(page(), [c].concat(r.fr));
    profileAbout(c, self);
    profileActs(c, r);
  }
  function profileAbout(c, self) {
    const el = $('#about');
    el.innerHTML = `<div class="about${c.ab ? '' : ' muted'}">${c.ab ? esc(c.ab) : (self ? 'Say something about yourself.' : 'Nothing here yet.')}</div>`
      + (self ? `<div class="row" style="margin-top:10px"><button class="btn sm dark" id="ab-e">EDIT</button></div>` : '');
    if (!self) return;
    $('#ab-e').onclick = () => {
      el.innerHTML = `<textarea maxlength="300">${esc(c.ab || '')}</textarea><div class="row" style="margin-top:10px"><button class="btn sm" id="ab-s">SAVE</button>`
        + `<button class="btn sm dark" id="ab-c">CANCEL</button><span class="muted" id="ab-n"></span></div>`;
      const ta = $('textarea', el), n = $('#ab-n'), upd = () => { n.textContent = ta.value.length + '/300'; };
      ta.oninput = upd; upd(); ta.focus();
      $('#ab-c').onclick = () => profileAbout(c, self);
      const save = $('#ab-s');
      save.onclick = busy(save, async () => {
        const r = await call('about', { text: ta.value });
        if (!said(r, 'Saved')) return;
        c.ab = r.ab; profileAbout(c, self);
      });
    };
  }
  function profileActs(c, r) {
    const el = $('#acts'), rel = r.rel, me = r.me;
    const B = (k, cls, label) => `<button class="btn ${cls}" data-k="${k}">${label}</button>`;
    let h = '';
    if (rel === 'self') h = `<a class="btn" href="/">EDIT AVATAR IN GAME</a><a class="btn dark" href="/account">ACCOUNT SETTINGS</a>`;
    else {
      if (rel === 'friend') h += (r.on && r.on.r ? `<a class="btn" href="/?join=${encodeURIComponent(c.n)}">JOIN</a>` : '') + B('unf', 'dark', 'UNFRIEND');
      else if (rel === 'out') h += B('cancel', 'dark', 'REQUEST SENT');
      else if (rel === 'in') h += B('acc', '', 'ACCEPT FRIEND') + B('dec', 'pink', 'DECLINE');
      else if (rel !== 'blocked') h += B('add', '', 'ADD FRIEND');
      h += rel === 'blocked' ? B('unblock', 'dark', 'UNBLOCK') : B('block', 'pink', 'BLOCK');
    }
    el.innerHTML = h;
    const redo = async (res, ok) => { if (said(res, ok)) profile(c.n); };
    const act = {
      add: () => call('freq', { name: c.n }).then(x => redo(x, 'Friend request sent')),
      acc: () => call('facc', { name: c.n }).then(x => redo(x, 'You\'re friends now!')),
      dec: () => call('fdec', { name: c.n }).then(x => redo(x, 'Declined')),
      cancel: () => call('fdel', { name: c.n }).then(x => redo(x, 'Request taken back')),
      unblock: () => call('block', { name: c.n, on: 0 }).then(x => redo(x, 'Unblocked'))
    };
    $$('button[data-k]', el).forEach(b => {
      const k = b.dataset.k;
      if (!me && k !== 'unblock') { b.onclick = goLogin; return; }
      if (k === 'unf') twice(b, 'UNFRIEND? CLICK AGAIN', () => call('fdel', { name: c.n }).then(x => redo(x, 'Unfriended')));
      else if (k === 'block') twice(b, 'BLOCK? CLICK AGAIN', () => call('block', { name: c.n, on: 1 }).then(x => redo(x, 'Blocked')));
      else b.onclick = busy(b, act[k]);
    });
  }

  // ---------------------------------------------------------------- /friends, /friends/requests, /friends/blocked
  async function friends(tab) {
    title('Friends');
    if (!await ensureWho()) { needLogin('Log in to see your friends.'); return; }
    const r = await call('friends');
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel empty">${esc(r.error)}</div>`; return; }
    const t = (href, label, k, n, dot) => `<a href="${href}"${k === tab ? ' class="on"' : ''}>${label} (${n})${dot ? `<span class="dot">${dot}</span>` : ''}</a>`;
    let body = '';
    if (tab === 'friends') {
      const list = r.f.slice().sort((a, b) => (!!b.on - !!a.on) || nameOf(a).localeCompare(nameOf(b)));
      body = `<h2>Friends <span class="c">${r.f.length}/${r.max}</span></h2>`
        + (list.length ? `<div class="list">${list.map((c, i) => friendRow(c, i)).join('')}</div>` : '<div class="empty">No friends yet. Add someone by their username above, or from the game\'s player list.</div>');
    } else if (tab === 'requests') {
      body = `<div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">Friend Requests <span class="c">${r.i.length}</span></h2>`
        + (r.i.length ? `<button class="btn sm pink" id="dec-all">DECLINE ALL</button>` : '') + `</div>`
        + (r.i.length ? `<div class="list">${r.i.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n)}">${esc(nameOf(c))}</a>`
          + `<span>@${esc(c.n)} · ${ago(c.at)}</span></div><button class="btn sm" data-acc="${esc(c.n)}">ACCEPT</button><button class="btn sm pink" data-dec="${esc(c.n)}">DECLINE</button></div>`).join('')}</div>`
          : '<div class="empty">No friend requests.</div>')
        + `<h2 style="margin-top:18px">Sent <span class="c">${r.o.length}</span></h2>`
        + (r.o.length ? `<div class="list">${r.o.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n)}">${esc(nameOf(c))}</a>`
          + `<span>@${esc(c.n)} · sent ${ago(c.at)}</span></div><button class="btn sm dark" data-cancel="${esc(c.n)}">CANCEL</button></div>`).join('')}</div>`
          : '<div class="empty">No requests waiting for an answer.</div>');
    } else {
      body = `<h2>Blocked <span class="c">${r.b.length}</span></h2>`
        + (r.b.length ? `<div class="list">${r.b.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n)}">${esc(nameOf(c))}</a>`
          + `<span>@${esc(c.n)}</span></div><button class="btn sm dark" data-unb="${esc(c.n)}">UNBLOCK</button></div>`).join('')}</div>`
          : '<div class="empty">You haven\'t blocked anyone.</div>');
    }
    page().innerHTML = `<div class="panel"><div class="row"><h1 class="grow">Friends</h1></div>`
      + `<form class="row" id="addf" style="margin-top:14px"><div class="grow"><input type="text" maxlength="20" placeholder="Add a friend by their username"></div><button class="btn" type="submit">SEND REQUEST</button></form></div>`
      + `<div class="tabs">${t('/friends', 'Friends', 'friends', r.f.length)}${t('/friends/requests', 'Requests', 'requests', r.i.length, r.i.length)}${t('/friends/blocked', 'Blocked', 'blocked', r.b.length)}</div>`
      + `<div class="panel" style="--i:1">${body}</div>`;
    fallbacks(page(), r.f.concat(r.i, r.o, r.b));
    const again = () => friends(tab);
    const f = $('#addf'), fb = $('button', f);
    f.onsubmit = busy(fb, async () => {
      const n = $('input', f).value.trim();
      if (!n) return;
      const x = await call('freq', { name: n });
      if (said(x, x.rel === 'friend' ? 'You\'re friends now!' : 'Friend request sent')) again();
    });
    $$('[data-unf]').forEach(b => twice(b, 'SURE?', () => call('fdel', { name: b.dataset.unf }).then(x => { if (said(x, 'Unfriended')) again(); })));
    $$('[data-acc]').forEach(b => b.onclick = busy(b, () => call('facc', { name: b.dataset.acc }).then(x => { if (said(x, 'You\'re friends now!')) again(); })));
    $$('[data-dec]').forEach(b => b.onclick = busy(b, () => call('fdec', { name: b.dataset.dec }).then(x => { if (said(x, 'Declined')) again(); })));
    $$('[data-cancel]').forEach(b => b.onclick = busy(b, () => call('fdel', { name: b.dataset.cancel }).then(x => { if (said(x, 'Request taken back')) again(); })));
    $$('[data-unb]').forEach(b => b.onclick = busy(b, () => call('block', { name: b.dataset.unb, on: 0 }).then(x => { if (said(x, 'Unblocked')) again(); })));
    const da = $('#dec-all');
    if (da) twice(da, 'DECLINE ALL? CLICK AGAIN', () => call('fdec', { all: 1 }).then(x => { if (said(x, 'Declined them all')) again(); }));
  }

  // ---------------------------------------------------------------- /private-server
  async function privateServer() {
    title('Private Server');
    if (!await ensureWho()) { needLogin('Log in to set up your private server.'); return; }
    const r = await call('ps');
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel empty">${esc(r.error)}</div>`; return; }
    renderPs(r);
  }
  function renderPs(r) {
    const s = r.mine, me = who();
    let h = '';
    if (!s) {
      h = `<div class="panel"><h1>Private Server</h1><div class="sub" style="margin:8px 0 14px">Your own server, free: only the people you choose get in. `
        + `Any weapon can be picked in it, and nothing played there counts toward your stats.</div>`
        + `<form class="row" id="mk"><div class="grow"><input type="text" maxlength="50" placeholder="${esc(me.name)}'s server"></div><button class="btn" type="submit">CREATE</button></form></div>`;
    } else {
      h = `<div class="panel"><div class="row"><div class="grow"><h1>${esc(s.name)}</h1><div class="sub">${s.on ? (s.n ? `${s.n} playing in it now` : 'Nobody in it right now') : 'Closed: Allow Joining is off'}</div></div>`
        + `<button class="btn big" id="join"${s.on ? '' : ' disabled'}>JOIN</button></div></div>`
        + `<div class="panel" style="--i:1"><h2>Configure</h2>`
        + `<div class="opt"><div class="grow"><b>Name</b><span>What the server list shows</span><form class="row" id="nm" style="margin-top:8px"><div class="grow"><input type="text" maxlength="50" value="${esc(s.name)}"></div><button class="btn sm" type="submit">SAVE</button></form></div></div>`
        + `<div class="opt"><div class="grow"><b>Allow Joining</b><span>Off: nobody can get in, and its link stops working</span></div><button class="sw${s.on ? ' on' : ''}" id="sw-on" aria-label="Allow Joining"></button></div>`
        + `<div class="opt"><div class="grow"><b>Friends Allowed</b><span>Your friends can join it from their server list</span></div><button class="sw${s.fr ? ' on' : ''}" id="sw-fr" aria-label="Friends Allowed"></button></div>`
        + `<div class="opt"><div class="grow"><b>Server Link</b><span>Anyone with it can join, guests too. Generate a new one and the old one stops working</span>`
        + (s.link ? `<div class="link" style="margin-top:8px"><input type="text" readonly value="${esc(s.link)}"><button class="btn sm" id="copy">COPY</button><button class="btn sm dark" id="gen">GENERATE</button></div>`
          : `<div class="row" style="margin-top:8px"><button class="btn sm" id="gen"${s.on ? '' : ' disabled'}>GENERATE LINK</button>${s.on ? '' : '<span class="muted">Turn Allow Joining on first</span>'}</div>`)
        + `</div></div></div>`
        + `<div class="panel" style="--i:2"><h2>Server Members <span class="c">${s.mem.length}/${s.max}</span></h2><div class="sub" style="margin-bottom:10px">They can join it from their server list.</div>`
        + `<form class="row" id="add" style="margin-bottom:12px"><div class="grow"><input type="text" maxlength="20" placeholder="Add someone by their username"></div><button class="btn" type="submit">ADD</button></form>`
        + (s.mem.length ? `<div class="list">${s.mem.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n)}">${esc(nameOf(c))}</a><span>@${esc(c.n)}</span></div>`
          + `<button class="btn sm pink" data-del="${esc(c.n)}">REMOVE</button></div>`).join('')}</div>` : '<div class="empty">No members yet.</div>') + `</div>`;
    }
    h += `<div class="panel" style="--i:3"><h2>Private Servers You Can Join <span class="c">${r.can.length}</span></h2>`
      + (r.can.length ? `<div class="list">${r.can.map((x, i) => `<div class="li" style="--i:${i}">${avatar({ n: x.owner, c: x.c, pic: x.pic })}<div class="nm"><a href="${profUrl(x.owner)}">${esc(x.name)}</a>`
        + `<span>${esc(x.odn || x.owner)}'s · ${x.why === 'member' ? 'you\'re a member' : 'friends allowed'} · ${x.n ? x.n + ' playing' : 'nobody in it'}</span></div>`
        + `<button class="btn sm" data-own="${esc(x.owner)}">JOIN</button></div>`).join('')}</div>`
        : '<div class="empty">None yet: your friends\' servers show here when they let their friends in.</div>') + `</div>`;
    page().innerHTML = h;
    fallbacks(page(), (s ? s.mem : []).concat(r.can.map(x => ({ n: x.owner, c: x.c }))));
    const re = x => { if (said(x.r, x.ok)) renderPs(x.r); };
    const mk = $('#mk');
    if (mk) mk.onsubmit = busy($('button', mk), async () => re({ r: await call('psmake', { name: $('input', mk).value.trim() }), ok: 'Your private server is ready!' }));
    $$('[data-own]').forEach(b => b.onclick = () => joinPs(b.dataset.own));
    if (!s) return;
    $('#join').onclick = () => joinPs(me.name);
    const nm = $('#nm');
    nm.onsubmit = busy($('button', nm), async () => re({ r: await call('psset', { name: $('input', nm).value }), ok: 'Saved' }));
    const sw = (id, k) => { const b = $(id); b.onclick = busy(b, async () => re({ r: await call('psset', { [k]: b.classList.contains('on') ? 0 : 1 }), ok: 'Saved' })); };
    sw('#sw-on', 'on'); sw('#sw-fr', 'fr');
    const gen = $('#gen');
    if (gen) gen.onclick = busy(gen, async () => re({ r: await call('pslink'), ok: 'New link made: the old one doesn\'t work any more' }));
    const cp = $('#copy');
    if (cp) cp.onclick = async () => {
      const inp = $('.link input');
      try { await navigator.clipboard.writeText(inp.value); } catch (e) { inp.select(); document.execCommand('copy'); }
      toast('Link copied');
    };
    const add = $('#add');
    add.onsubmit = busy($('button', add), async () => {
      const n = $('input', add).value.trim();
      if (n) re({ r: await call('psadd', { name: n }), ok: n + ' can join now' });
    });
    $$('[data-del]').forEach(b => twice(b, 'SURE?', async () => re({ r: await call('psdel', { name: b.dataset.del }), ok: 'Removed' })));
  }

  // ---------------------------------------------------------------- /account
  async function account() {
    title('Account');
    if (!await ensureWho()) { needLogin('Log in to change your account.'); return; }
    const r = await call('acct');
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel empty">${esc(r.error)}</div>`; return; }
    const c = r.card, w = who();
    setWho({ name: c.n, dn: c.dn, id: c.id, dnNext: w ? w.dnNext : 0 });
    const next = w && w.dnNext > Date.now() ? w.dnNext : 0;
    const pr = r.pr || { req: 1, join: 1 };
    page().innerHTML = `<div class="panel"><div class="row"><div class="grow"><h1>Account</h1><div class="sub">@${esc(c.n)}</div></div><button class="btn pink" id="out">LOG OUT</button></div>`
      + `<div class="meta" style="margin-top:14px"><span>Username</span><span>${esc(c.n)}</span><span>Display name</span><span>${esc(c.dn)}</span><span>User ID</span><span>${num(c.id)}</span>`
      + `<span>Joined</span><span>${date(c.at)}</span><span>Cubes</span><span>${num(r.cubes)}</span><span>Premium Pass</span><span>${c.prem || (r.paid && r.paid.prem) ? 'Yes' : 'No'}</span></div></div>`
      + `<div class="panel" style="--i:1"><h2>Display Name</h2><div class="sub" style="margin-bottom:10px">What everyone sees in the game. You can change it once every 7 days${next ? `: next on ${date(next)}` : ''}.</div>`
      + `<form class="row" id="dn"><div class="grow"><input type="text" maxlength="20" value="${esc(c.dn)}"></div><button class="btn" type="submit">SAVE</button></form><div class="err" id="dn-e"></div></div>`
      + `<div class="panel" style="--i:2"><h2>Password</h2><form class="login" id="pw" style="margin:0;max-width:420px">`
      + `<input type="text" name="u" value="${esc(c.n)}" autocomplete="username" hidden>`
      + `<label class="f">Current password<input type="password" name="o" autocomplete="current-password" maxlength="200"></label>`
      + `<label class="f">New password<input type="password" name="n" autocomplete="new-password" maxlength="200"></label>`
      + `<label class="f">New password again<input type="password" name="n2" autocomplete="new-password" maxlength="200"></label>`
      + `<div class="err" id="pw-e"></div><div><button class="btn" type="submit">CHANGE PASSWORD</button></div></form></div>`
      + `<div class="panel" style="--i:3"><h2>Privacy</h2>`
      + `<div class="opt"><div class="grow"><b>Friend requests</b><span>Who can send you one</span></div><span class="muted" id="req-l">${pr.req ? 'Everyone' : 'No one'}</span><button class="sw${pr.req ? ' on' : ''}" id="sw-req" aria-label="Friend requests"></button></div>`
      + `<div class="opt"><div class="grow"><b>Join me</b><span>Who can join you in your server</span></div><span class="muted" id="join-l">${pr.join ? 'Friends' : 'No one'}</span><button class="sw${pr.join ? ' on' : ''}" id="sw-join" aria-label="Join me"></button></div></div>`;
    const dn = $('#dn');
    dn.onsubmit = busy($('button', dn), async () => {
      $('#dn-e').textContent = '';
      const x = await call('dname', { dn: $('input', dn).value });
      if (x.out) { goLogin(); return; }
      if (!x.ok) { $('#dn-e').textContent = (x.error || 'That didn\'t work.') + (x.dnNext ? ' Next: ' + date(x.dnNext) + '.' : ''); return; }
      setWho(x); toast('Display name saved'); nav(); account();
    });
    const pw = $('#pw');
    pw.onsubmit = busy($('button', pw), async () => {
      const e = $('#pw-e');
      e.textContent = '';
      if (pw.n.value !== pw.n2.value) { e.textContent = 'The new passwords don\'t match.'; return; }
      const x = await call('pass', { old: pw.o.value, pass: pw.n.value });
      if (x.out) { goLogin(); return; }
      if (!x.ok) { e.textContent = x.error || 'That didn\'t work.'; return; }
      pw.reset(); toast('Password changed');
    });
    const priv = (id, k, lab, on, off) => {
      const b = $(id);
      b.onclick = busy(b, async () => {
        const x = await call('priv', { [k]: b.classList.contains('on') ? 0 : 1 });
        if (!said(x, 'Saved')) return;
        b.classList.toggle('on', !!x.pr[k]);
        $(lab).textContent = x.pr[k] ? on : off;
      });
    };
    priv('#sw-req', 'req', '#req-l', 'Everyone', 'No one');
    priv('#sw-join', 'join', '#join-l', 'Friends', 'No one');
    const out = $('#out');
    out.onclick = busy(out, async () => {
      await call('logout');
      tok.drop();
      location.href = '/login';
    });
  }

  // ---------------------------------------------------------------- which page
  function route() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const p = location.pathname.replace(/\/+$/, '') || '/home';
    const m = /^\/profile\/(\w{1,20})$/.exec(p);
    const me = who();
    active = m ? (me && me.name.toLowerCase() === m[1].toLowerCase() ? 'me' : '') : p === '/home' ? 'home' : p.startsWith('/friends') ? 'friends'
      : p === '/private-server' ? 'ps' : p === '/account' ? 'account' : p === '/login' ? 'login' : '';
    frame();
    const go = m ? profile(m[1]) : p === '/friends' ? friends('friends') : p === '/friends/requests' ? friends('requests') : p === '/friends/blocked' ? friends('blocked')
      : p === '/private-server' ? privateServer() : p === '/account' ? account() : p === '/login' ? login() : home();
    // (the page pops in once; drawn again after a change, it just changes)
    Promise.resolve(go).catch(e => { page().innerHTML = `<div class="panel empty">Something went wrong: ${esc(e && e.message)}</div>`; })
      .then(() => setTimeout(() => page().classList.add('calm'), 700));
  }
  route();
})();
