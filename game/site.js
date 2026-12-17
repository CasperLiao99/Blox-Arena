/* =====================================================================
   site.js — the game's website (server.js SITE): /home, /users/<id>/profile
   (Roblox's address; /profile/<name> goes there), /search?q=, /friends
   (/requests, /blocked), /private-server, /account, /login. The search
   bar in the top bar finds players by name; the Account page picks the
   theme (System, Dark or Light) and adds the email a password change
   needs.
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
  const setWho = r => lsSet('bloxarena.who', JSON.stringify({ name: String(r.name), dn: String(r.dn || r.name), id: +r.id || null, dnNext: +r.dnNext || 0,
    role: r.role === 'owner' || r.role === 'admin' ? r.role : null }));      // (role: the Owner or an admin, server.js roleOf)

  // ---------------------------------------------------------------- the theme
  /* Roblox's (their ask, 2026-12-09): System, the default, follows the computer's light or dark
     mode, as it changes; Dark; Light. Kept in this browser, and on the account when logged in
     (another browser takes it at the next login). The page's head sets it before anything shows
     (server.js sitePage), so there's no flash of the other one */
  const THEMES = [['system', 'System'], ['dark', 'Dark'], ['light', 'Light']];
  const themeOf = () => { const t = lsGet('bloxarena.theme'); return t === 'dark' || t === 'light' ? t : 'system'; };
  const sysLight = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function applyTheme() {
    const t = themeOf();
    document.documentElement.dataset.theme = t === 'system' ? (sysLight && sysLight.matches ? 'light' : 'dark') : t;
  }
  function setTheme(t, save) {
    lsSet('bloxarena.theme', t);
    applyTheme();
    if (save && tok.get()) call('theme', { theme: t });
  }
  if (sysLight) { if (sysLight.addEventListener) sysLight.addEventListener('change', applyTheme); else if (sysLight.addListener) sysLight.addListener(applyTheme); }
  window.addEventListener('storage', e => { if (e.key === 'bloxarena.theme') applyTheme(); });     // (another tab picked one)
  applyTheme();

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
    --green: rgba(85,255,127,.5); --pink: rgba(255,85,127,.55); --blue: rgba(76,174,255,.5); --orange: rgba(255,170,60,.55);
    /* the theme (Dark; Light below): the page, its text, the glass, the wells, the fields */
    --bg: #10131a; --bg-a: #2f3a50; --bg-b: #1d2a2a; --bg-c: #161a23; --bg-d: #0d1016;
    --fg: #fff; --fg2: rgba(255,255,255,.72); --fg3: rgba(255,255,255,.6); --ts: var(--outline); --ink-green: rgb(85,255,127); --ink-red: rgb(255,120,150);
    --nav: rgba(30,30,30,.72); --panel: rgba(60,60,60,.5); --well: rgba(0,0,0,.3); --well2: rgba(0,0,0,.45); --field: rgba(0,0,0,.45); --field-on: rgba(0,0,0,.6);
    --hover: rgba(255,255,255,.1); --sel: rgba(255,255,255,.18); --rule: rgba(255,255,255,.12); --sw-off: rgba(0,0,0,.6);
    --thumb: rgba(255,255,255,.26); --thumb-on: rgba(255,255,255,.45); color-scheme: dark; }
  html[data-theme=light] { --bg: #e9edf3; --bg-a: #ffffff; --bg-b: #d9e6ef; --bg-c: #f3f5f9; --bg-d: #dde3eb;
    --fg: #1b2130; --fg2: rgba(27,33,48,.74); --fg3: rgba(27,33,48,.58); --ts: none; --ink-green: rgb(16,150,70); --ink-red: rgb(205,35,80);
    --line: rgb(160,168,182); --glow: 0 0 22px 4px rgba(40,50,70,.13);
    --nav: rgba(255,255,255,.84); --panel: rgba(255,255,255,.74); --well: rgba(20,30,50,.06); --well2: rgba(20,30,50,.09); --field: rgba(255,255,255,.92); --field-on: #fff;
    --hover: rgba(20,30,50,.07); --sel: rgba(20,30,50,.13); --rule: rgba(20,30,50,.12); --sw-off: rgba(20,30,50,.28);
    --thumb: rgba(20,30,50,.24); --thumb-on: rgba(20,30,50,.42); color-scheme: light;
    /* (the see-through greens and pinks are for a dark page: on a light one they're stronger) */
    --green: rgba(40,205,95,.88); --pink: rgba(245,75,120,.88); --blue: rgba(45,145,245,.88); --orange: rgba(245,150,35,.9); }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html, body { margin: 0; min-height: 100%; }
  /* (the page's colour is on html, as the page's head sets it first: body's own would cover the glow below) */
  html { background: var(--bg); }
  body { font: 600 14px Montserrat, system-ui, sans-serif; color: var(--fg); background: transparent; overflow-y: scroll; }
  body::before { content: ''; position: fixed; inset: 0; z-index: -1; background: radial-gradient(1200px 600px at 50% -10%, var(--bg-a), transparent 70%),
    radial-gradient(900px 500px at 100% 100%, var(--bg-b), transparent 70%), linear-gradient(var(--bg-c), var(--bg-d)); }
  a { color: inherit; }
  .t { text-shadow: var(--ts); }
  /* scrollbars: a slim rounded bar, no track, no arrows (their ask, 2026-12-09: the default "is ugly") */
  ::-webkit-scrollbar { width: 12px; height: 12px; background: transparent; }
  ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; }
  ::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 99px; background: var(--thumb) padding-box; }
  ::-webkit-scrollbar-thumb:hover { background-color: var(--thumb-on); }
  ::-webkit-scrollbar-thumb:active { background-color: var(--thumb-on); border-width: 2px; }
  @supports not selector(::-webkit-scrollbar) { * { scrollbar-width: thin; scrollbar-color: var(--thumb) transparent; } }
  /* top bar */
  .nav { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 18px; height: 58px; padding: 0 22px; background: var(--nav);
    border-bottom: 2px solid var(--line); box-shadow: var(--glow); backdrop-filter: blur(8px); }
  .logo { font: 800 20px Montserrat, sans-serif; letter-spacing: 1px; text-decoration: none; text-shadow: var(--ts); white-space: nowrap; }
  .logo b { color: var(--ink-green); }
  .nav nav { display: flex; gap: 4px; flex: 0 1 auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .nav nav::-webkit-scrollbar { display: none; }
  .nav nav a { padding: 8px 12px; border-radius: 6px; text-decoration: none; font-weight: 700; white-space: nowrap; text-shadow: var(--ts);
    transition: background .15s var(--sine); }
  .nav nav a:hover { background: var(--hover); }
  .nav nav a.on { background: var(--sel); }
  .nav-r { display: flex; align-items: center; gap: 10px; white-space: nowrap; margin-left: auto; }
  /* the left side (Roblox's; their ask, 2026-12-17: "somethings just stay at left side"): your card, then your pages, the
     Owner's and admins' under Staff. Logged out there's none. On a narrow window it's a drawer: the top bar's ☰ */
  .shell { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
  body.has-side .shell { grid-template-columns: 236px minmax(0, 1fr); }
  .side, .side-dim { display: none; }
  .shell > main { width: 100%; min-width: 0; }      /* (a grid item with auto margins would shrink to what's in it: the page keeps its width, up to its max) */
  body.has-side .side { display: grid; align-content: start; gap: 10px; position: sticky; top: 58px; height: calc(100vh - 58px); overflow-y: auto; padding: 14px 12px 24px;
    background: var(--nav); border-right: 2px solid var(--line); backdrop-filter: blur(8px); }
  .side .card { display: flex; align-items: center; gap: 11px; padding: 8px; border-radius: 6px; text-decoration: none; min-width: 0; transition: background .15s var(--sine), scale .1s var(--sine); }
  .side .card:hover { background: var(--hover); } .side .card:active { scale: .97; }
  .side .card .av { width: 58px; height: 58px; flex: none; }
  .side .card .nm { display: grid; justify-items: start; min-width: 0; }
  .side .card b, .side .card .nm > span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .side .card b { font-size: 15px; text-shadow: var(--ts); } .side .card .nm > span { font-size: 12px; color: var(--fg2); }
  .side .chip { margin-top: 4px; padding: 2px 8px; border-radius: 999px; font: 800 11px Montserrat, sans-serif; font-style: normal; background: var(--sel); }
  .side .chip.owner { background: rgba(255,200,60,.35); }
  .sl { display: grid; gap: 2px; }
  .sl a { display: flex; align-items: center; gap: 12px; height: 42px; padding: 0 12px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 15px; text-shadow: var(--ts);
    transition: background .15s var(--sine), scale .1s var(--sine); }
  .sl a:hover { background: var(--hover); } .sl a:active { scale: .97; }
  .sl a.on { background: var(--sel); }
  .sl a .dot { margin-left: auto; }
  .sl .sh { padding: 12px 12px 4px; font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--fg3); }
  .sl .stop { display: none; }
  .sl hr { width: 100%; border: 0; border-top: 1px solid var(--rule); margin: 6px 0; }
  .si { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .burger { display: none; place-items: center; width: 38px; height: 38px; margin-right: -8px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--fg);
    cursor: pointer; transition: background .15s var(--sine), scale .1s var(--sine); }
  .burger:hover { background: var(--hover); } .burger:active { scale: .93; }
  .burger .si { width: 24px; height: 24px; stroke-width: 2.2; }
  @media (max-width: 900px) {
    body.has-side .shell { grid-template-columns: minmax(0, 1fr); }
    body.has-side .side { position: fixed; left: 0; top: 58px; bottom: 0; width: 264px; height: auto; z-index: 20; translate: -102% 0; transition: translate .2s var(--sine); box-shadow: var(--glow); }
    body.side-on .side { translate: 0 0; }
    body.has-side .side-dim { display: block; position: fixed; inset: 58px 0 0; z-index: 19; background: rgba(0,0,0,.35); opacity: 0; pointer-events: none; transition: opacity .2s var(--sine); }
    body.side-on .side-dim { opacity: 1; pointer-events: auto; }
    body.has-side .burger { display: grid; }
    body.has-side .nav nav { display: none; }      /* (the top bar's own links: in the drawer, at its top) */
    .sl .stop { display: grid; gap: 2px; }
  }
  .nav-r .me { display: flex; align-items: center; gap: 8px; text-decoration: none; font-weight: 700; text-shadow: var(--ts); }
  .nav-r .me .av { width: 32px; height: 32px; }
  /* the search bar, in the middle of the top bar (Roblox's): players by name, as you type */
  .srch { position: relative; flex: 1 1 240px; min-width: 150px; max-width: 440px; margin: 0 auto; }
  .srch input[type=search] { width: 100%; height: 38px; padding: 0 12px 0 36px; border-radius: 6px; border: 2px solid var(--line); background: var(--field); color: var(--fg);
    font: 700 14px Montserrat, sans-serif; outline: none; transition: border-color .15s var(--sine), background .15s var(--sine); }
  .srch input[type=search]::placeholder { color: var(--fg3); }
  .srch input[type=search]::-webkit-search-cancel-button { display: none; }
  .srch input[type=search]:focus { border-color: rgb(85,255,127); background: var(--field-on); }
  .srch svg.mag { position: absolute; left: 11px; top: 50%; translate: 0 -50%; width: 17px; height: 17px; fill: none; stroke: var(--fg2); stroke-width: 2.4; stroke-linecap: round; pointer-events: none; }
  .sdrop { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 30; display: grid; padding: 6px; border-radius: 6px; border: 2px solid var(--line);
    background: var(--nav); box-shadow: var(--glow); backdrop-filter: blur(12px); transform-origin: top center; animation: drop .18s var(--back); }
  .sdrop.hidden { display: none; }
  @keyframes drop { from { scale: .96; opacity: 0; } to { scale: 1; opacity: 1; } }
  .sdrop a { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 6px; text-decoration: none; min-width: 0; }
  .sdrop a.hi, .sdrop a:hover { background: var(--sel); }
  .sdrop .av { width: 32px; height: 32px; }
  .sdrop .nm { display: grid; min-width: 0; }
  .sdrop .nm b, .sdrop .nm span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sdrop .nm b { text-shadow: var(--ts); } .sdrop .nm span { font-size: 12px; color: var(--fg2); }
  .sdrop .all { justify-content: center; font-weight: 800; color: var(--fg2); border-top: 1px solid var(--rule); border-radius: 0 0 6px 6px; margin-top: 4px; padding-top: 9px; }
  .sdrop .none { padding: 10px; text-align: center; color: var(--fg3); font-weight: 700; }
  .pgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .pcard { display: grid; justify-items: center; gap: 4px; padding: 14px 8px 12px; border-radius: 6px; background: var(--well); text-decoration: none; min-width: 0;
    animation: pop .25s var(--back) backwards; animation-delay: calc(var(--i, 0) * 25ms); transition: background .15s var(--sine), scale .1s var(--sine); }
  .pcard:hover { background: var(--sel); } .pcard:active { scale: .97; }
  .pcard .av { width: 96px; height: 96px; margin-bottom: 6px; }
  .pcard b, .pcard span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pcard b { text-shadow: var(--ts); } .pcard span { font-size: 12px; color: var(--fg2); } .pcard span.on { color: var(--ink-green); }
  main { max-width: 1000px; margin: 0 auto; padding: 26px 20px 60px; display: grid; gap: 16px; }
  /* panels, as the game's */
  .panel { background: var(--panel); border: 2px solid var(--line); border-radius: 6px; box-shadow: var(--glow); padding: 16px 18px; backdrop-filter: blur(6px);
    animation: pop .3s var(--back) backwards; animation-delay: calc(var(--i, 0) * 40ms); }
  @keyframes pop { from { scale: .9; opacity: 0; } to { scale: 1; opacity: 1; } }
  main.calm .panel, main.calm .li, main.calm .pcard { animation: none; }
  h1 { font: 800 30px/1.15 Montserrat, sans-serif; margin: 0; text-shadow: var(--ts); overflow-wrap: anywhere; }
  h2 { font: 800 18px Montserrat, sans-serif; margin: 0 0 12px; text-shadow: var(--ts); display: flex; align-items: center; gap: 8px; }
  h2 .c { font-size: 13px; color: var(--fg2); font-weight: 700; }
  .sub { color: var(--fg2); font-weight: 600; text-shadow: var(--ts); }
  .muted { color: var(--fg3); }
  /* the theme picker (Account): three choices side by side */
  .seg { display: inline-flex; padding: 3px; gap: 3px; border-radius: 8px; border: 2px solid var(--line); background: var(--well2); }
  .seg button { border: 0; border-radius: 6px; padding: 8px 16px; background: transparent; color: var(--fg); font: 800 13px Montserrat, sans-serif; cursor: pointer;
    text-shadow: var(--ts); transition: background .15s var(--sine), scale .1s var(--sine); }
  .seg button:hover { background: var(--hover); } .seg button:active { scale: .94; }
  .seg button.on { background: var(--green); color: #fff; text-shadow: var(--outline); }
  .ok-tag { color: var(--ink-green); font-weight: 800; }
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
  input[type=text], input[type=password], input[type=email] { width: 100%; padding: 10px 12px; border-radius: 6px; border: 2px solid var(--line); background: var(--field);
    color: var(--fg); font: 700 14px Montserrat, sans-serif; outline: none; transition: border-color .15s var(--sine), background .15s var(--sine); }
  input:focus { border-color: rgb(85,255,127); background: var(--field-on); }
  input::placeholder, textarea::placeholder { color: var(--fg3); }
  textarea { width: 100%; min-height: 96px; resize: vertical; padding: 10px 12px; border-radius: 6px; border: 2px solid var(--line); background: var(--field);
    color: var(--fg); font: 600 14px/1.45 Montserrat, sans-serif; outline: none; }
  label.f { display: grid; gap: 6px; font-weight: 700; text-shadow: var(--ts); }
  label.f em { font-style: normal; font-weight: 600; color: var(--fg2); }
  .err { color: var(--ink-red); font-weight: 700; text-shadow: var(--ts); min-height: 18px; }
  /* a switch (Allow Joining, Friends Allowed) */
  .sw { position: relative; width: 52px; height: 28px; border-radius: 999px; border: 2px solid var(--line); background: var(--sw-off); cursor: pointer; flex: none;
    transition: background .2s var(--sine); }
  .sw::before { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.6);
    transition: translate .25s var(--back); }
  .sw.on { background: rgba(85,255,127,.6); } .sw.on::before { translate: 24px 0; }
  .sw:disabled { opacity: .5; cursor: default; }
  .opt { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--rule); }
  .opt:first-of-type { border-top: 0; }
  .opt b { display: block; text-shadow: var(--ts); } .opt span { color: var(--fg2); font-size: 12px; }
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
  .tag { color: #fff; padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,.5); font: 800 11px Montserrat, sans-serif; letter-spacing: .4px; text-shadow: var(--outline); }
  .tag.lv { background: rgba(110,228,255,.35); } .tag.prem { background: rgba(255,194,61,.45); } .tag.on { background: rgba(85,255,127,.4); }
  .about { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
  .stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
  .stat { background: var(--well); border-radius: 6px; padding: 10px 12px; }
  .stat b { display: block; font: 800 22px Montserrat, sans-serif; text-shadow: var(--ts); }
  .stat span { color: var(--fg2); font-size: 12px; font-weight: 700; }
  .fgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
  .fcell { display: grid; justify-items: center; gap: 6px; text-decoration: none; padding: 8px 4px; border-radius: 6px; transition: background .15s var(--sine); min-width: 0; }
  .fcell:hover { background: var(--hover); }
  .fcell .av { width: 72px; height: 72px; }
  .fcell span { font-weight: 700; font-size: 12px; text-shadow: var(--ts); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Credit: the money on your account, what adds to it, and its history */
  .cr-n { font: 800 34px Montserrat, sans-serif; color: var(--ink-green); text-shadow: var(--ts); margin-bottom: 4px; } .cr-n.neg { color: var(--ink-red); }
  .cr-add { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; } .cr-add .btn[disabled] { opacity: .4; cursor: default; }
  .cr-h { margin: 18px 0 8px; font: 800 14px Montserrat, sans-serif; text-shadow: var(--ts); }
  .cr-tx { display: grid; grid-template-columns: auto 1fr auto; gap: 7px 16px; font-weight: 700; padding: 10px 12px; border-radius: 6px; background: var(--well); }
  .cr-tx .d { color: var(--fg2); } .cr-tx .pos { color: var(--ink-green); } .cr-tx .neg { color: var(--ink-red); } .cr-tx .pos, .cr-tx .neg { text-align: right; }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; font-weight: 700; }
  .meta span:nth-child(odd) { color: var(--fg2); }
  /* lists (friends, requests, members) */
  .list { display: grid; gap: 8px; }
  .li { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 6px; background: var(--well); animation: pop .25s var(--back) backwards;
    animation-delay: calc(var(--i, 0) * 25ms); }
  .li .nm { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .li .nm a { font-weight: 800; text-decoration: none; text-shadow: var(--ts); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .li .nm a:hover { text-decoration: underline; }
  .li .nm span { font-size: 12px; color: var(--fg2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .li .nm span.on { color: var(--ink-green); }
  .empty { padding: 18px; text-align: center; color: var(--fg3); font-weight: 700; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .tabs a { padding: 8px 14px; border-radius: 6px; border: 2px solid transparent; background: var(--well2); text-decoration: none; font-weight: 800; text-shadow: var(--ts);
    transition: background .15s var(--sine), border-color .15s var(--sine); }
  .tabs a:hover { background: var(--sel); }
  .tabs a.on { border-color: var(--line); background: var(--green); color: #fff; text-shadow: var(--outline); }
  .dot { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; margin-left: 6px; border-radius: 999px; background: rgb(255,85,127);
    color: #fff; font: 800 11px Montserrat, sans-serif; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
  .card { display: grid; gap: 6px; text-decoration: none; padding: 16px; transition: filter .15s var(--sine), scale .1s var(--sine); }
  .card:hover { filter: brightness(1.15); } .card:active { scale: .97; }
  .card b { font: 800 17px Montserrat, sans-serif; text-shadow: var(--ts); }
  .card span { color: var(--fg2); font-size: 13px; }
  .card.green { background: rgba(85,255,127,.3); }
  .hero { text-align: center; padding: 40px 20px; display: grid; gap: 12px; justify-items: center; }
  .hero h1 { font-size: 46px; letter-spacing: 2px; }
  .login { max-width: 400px; width: 100%; margin: 30px auto 0; display: grid; gap: 14px; }
  .chk { display: flex; align-items: center; gap: 8px; font-weight: 700; cursor: pointer; text-shadow: var(--ts); }
  .chk input { width: 18px; height: 18px; accent-color: rgb(85,255,127); }
  /* the front page (logged out) and sign up: the title, then the form beside it (under it on a phone) */
  .land { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 50px; min-height: 60vh; }
  .land .hero { flex: 1 1 340px; max-width: 520px; }
  .land .login { flex: 0 1 400px; margin: 0; }
  .hint { font-size: 12px; font-weight: 600; color: var(--fg2); min-height: 15px; }
  .hint.bad { color: var(--ink-red); font-weight: 700; }
  .share .lock svg { width: 46px; height: 46px; fill: rgb(255,200,80); filter: drop-shadow(0 2px 3px rgba(0,0,0,.4)); }
  .share .sub a { color: inherit; text-decoration: underline; }
  .link { display: flex; gap: 8px; }
  .link input { font-size: 12px; }
  /* a note that comes and goes (saved, didn't work) */
  #toast { color: #fff; position: fixed; left: 50%; bottom: 28px; translate: -50% 0; z-index: 20; padding: 10px 18px; border-radius: 6px; background: rgba(0,0,0,.78); border: 2px solid var(--line);
    box-shadow: var(--glow); font-weight: 800; text-shadow: var(--outline); pointer-events: none; opacity: 0; scale: .9; transition: opacity .2s var(--sine), scale .3s var(--back); }
  #toast.on { opacity: 1; scale: 1; } #toast.bad { border-color: rgb(255,85,127); }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--rule); border-top-color: var(--fg); animation: spin .8s linear infinite; margin: 30px auto; }
  @keyframes spin { to { rotate: 360deg; } }
  /* the Owner's and admins' (their ask, 2026-12-13): Kick (orange) and Ban (red) open a box in the middle of the page
     (the reason, a ban's length years to seconds, Cancel and Kick / Ban, an X at its top right; a click off it closes it) */
  .btn.red { background: rgba(232,46,62,.7); } .btn.gold { background: rgba(255,200,60,.6); } .btn.purple { background: rgba(170,110,255,.6); }
  html[data-theme=light] .btn.red { background: rgba(222,38,55,.9); } html[data-theme=light] .btn.gold { background: rgba(232,170,20,.92); } html[data-theme=light] .btn.purple { background: rgba(140,80,240,.88); }
  .mod { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; padding: 16px; background: rgba(8,10,15,.55); animation: fade .16s var(--sine); }
  @keyframes fade { from { opacity: 0; } }
  .mbox { position: relative; width: 460px; max-width: 100%; max-height: calc(100vh - 32px); overflow-y: auto; display: grid; gap: 8px; animation: pop .3s var(--back); }
  .mbox.wide { width: 600px; }
  .mbox h2 { margin: 0 44px 0 0; font-size: 22px; overflow-wrap: anywhere; }
  .mx { position: absolute; top: 12px; right: 12px; width: 34px; height: 34px; padding: 0; border-radius: 6px; border: 2px solid var(--line); background: rgba(0,0,0,.6);
    display: grid; place-items: center; cursor: pointer; transition: scale .1s var(--sine), background .15s var(--sine); }
  .mx:hover { background: var(--pink); } .mx:active { scale: .9; }
  .mx svg { width: 17px; height: 17px; fill: #fff; }
  .mbox textarea { min-height: 0; resize: none; }
  .mlen { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .mlen label { display: grid; gap: 4px; justify-items: center; min-width: 0; font: 700 11px Montserrat, sans-serif; color: var(--fg2); }
  .mlen input { width: 100%; height: 40px; padding: 0; text-align: center; border-radius: 6px; border: 2px solid var(--line); background: var(--field); color: var(--fg);
    font: 800 16px Montserrat, sans-serif; outline: none; }
  .mlen input:focus { border-color: rgb(255,85,127); background: var(--field-on); }
  .msum { padding: 8px 10px; border-radius: 6px; background: var(--well2); font-weight: 700; font-size: 13px; text-align: center; }
  .msum.perm, .msum.bad { color: var(--ink-red); }
  .macts { display: flex; gap: 10px; margin-top: 4px; } .macts .btn { flex: 1; height: 42px; font-size: 15px; }
  .mamt { display: flex; gap: 8px; justify-content: center; } .mamt input { width: 180px; text-align: center; font-size: 20px; font-weight: 800; }
  .mq { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
  .bannote { padding: 10px 12px; border-radius: 6px; background: rgba(232,46,62,.18); border: 2px solid rgba(232,46,62,.6); font-weight: 700; line-height: 1.45; }
  .tag.ban { background: rgba(232,46,62,.6); } .tag.adm { background: rgba(255,200,60,.5); }
  .bl .li { align-items: flex-start; } .bl .nm { gap: 3px; } .bl .nm .why { font-size: 13px; color: var(--fg); white-space: normal; overflow-wrap: anywhere; }
  .bl .nm .perm { color: var(--ink-red); font-weight: 800; } .bl .acts { display: grid; gap: 6px; flex: none; width: 110px; }
  @media (max-width: 720px) { .mlen { grid-template-columns: repeat(4, 1fr); } }
  @media (max-width: 720px) { .nav { gap: 10px; padding: 0 10px; } .logo { font-size: 16px; } .srch { flex-basis: 150px; min-width: 120px; } .nav-r .me span { display: none; } h1 { font-size: 24px; } .body { width: 150px; height: 225px; } }
  /* a friend's party invite, sent from the game while you weren't in it (their call, 2026-12-17): on Home, and a pop-up
     in the bottom corner of any other page as it comes. JOIN (green) opens the game in their party, the cross says no */
  .li.inv .nm .it { font-size: 14px; color: var(--fg); white-space: normal; } .li.inv .nm .it a { text-decoration: none; font-weight: 800; }
  #ipops { position: fixed; right: 16px; bottom: 16px; z-index: 30; display: grid; gap: 10px; width: min(380px, calc(100vw - 32px)); }
  .ipop { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 6px; border: 2px solid var(--line); background: var(--nav); box-shadow: var(--glow);
    backdrop-filter: blur(12px); animation: ipIn .35s var(--back); }
  .ipop.out { animation: ipOut .22s var(--sine) forwards; }
  @keyframes ipIn { from { opacity: 0; translate: 40px 0; } } @keyframes ipOut { to { opacity: 0; translate: 40px 0; } }
  .ipop .nm { flex: 1; min-width: 0; display: grid; gap: 2px; } .ipop .nm .it { font-size: 13px; text-shadow: var(--ts); } .ipop .nm .it a { font-weight: 800; text-decoration: none; }
  .ipop .nm span:last-child { font-size: 12px; color: var(--fg2); } .ipop .av { width: 44px; height: 44px; }
  .btn.x { width: 34px; padding: 5px 0; }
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
  /** a player's profile address: Roblox's, by User ID (by username for an account without one yet) */
  const profUrl = (n, id) => (+id > 0 ? `/users/${+id}/profile` : '/profile/' + encodeURIComponent(n));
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
    location.href = '/play';
  }

  // ---------------------------------------------------------------- the page
  const page = () => $('#page');
  let active = '';
  /** the top bar (Roblox's): the site's own pages (Private Server; Create for the Owner and admins), the search, PLAY and
      you (or LOG IN). Your own pages are down the left side (side) */
  function nav() {
    const me = who();
    const link = (href, label, k) => `<a href="${href}"${k === active ? ' class="on"' : ''}>${label}</a>`;
    // (your picture without ?v: the server doesn't keep that one long, so a new look shows)
    const pic = me ? `<img class="av" alt="" src="/pic/${encodeURIComponent(me.name.toLowerCase())}/head.png" data-fb="0">` : '';
    const q = active === 'search' ? (new URLSearchParams(location.search).get('q') || '') : '';
    $('#nav').innerHTML = (me ? `<button class="burger" type="button" aria-label="Your pages" aria-expanded="false">${sideSvg('menu')}</button>` : '')
      + `<a class="logo" href="/home">BLOX <b>ARENA</b></a><nav>` + link('/private-server', 'Private Server', 'ps') + (me && me.role ? link('/create', 'Create', 'create') : '') + `</nav>`
      + `<form class="srch" role="search" action="/search" autocomplete="off"><svg class="mag" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>`
      + `<input type="search" name="q" maxlength="20" placeholder="Search players" aria-label="Search players" spellcheck="false" value="${esc(q)}"><div class="sdrop hidden" role="listbox"></div></form>`
      + `<div class="nav-r"><a class="btn" href="/play">PLAY</a>`
      + (me ? `<a class="me" href="${profUrl(me.name, me.id)}">${pic}<span>${esc(me.dn || me.name)}</span></a>`
        : (active === 'login' ? '' : `<a class="btn dark" href="/login?next=${encodeURIComponent(here())}">LOG IN</a>`)
          + (active === 'signup' ? '' : `<a class="btn dark" href="/signup?next=${encodeURIComponent(here())}">SIGN UP</a>`)) + `</div>`;
    side(me);
    fallbacks($('#nav'));
    searchBar($('.srch', $('#nav')));
  }
  /* the left side's pictures: drawn lines, as Roblox's (24 x 24, CSS .si) */
  const SIDE_IC = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
    friends: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.1-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M16.6 14.6c2.7.2 4.4 2 4.9 4.9"/>',
    avatar: '<path d="M8 3.5 3.5 6.5l2 4 2-1v11h9v-11l2 1 2-4L16 3.5c-.6 1.6-2.1 2.5-4 2.5s-3.4-.9-4-2.5z"/>',
    account: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16.2c.5-1.6 1.7-2.4 3.2-2.4s2.7.8 3.2 2.4M14.5 10h4M14.5 13.5h3"/>',
    play: '<path d="M7.5 4.8v14.4L19 12z"/>',
    server: '<rect x="3.5" y="4" width="17" height="6.5" rx="1.5"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5"/><path d="M7 7.25h.01M7 16.75h.01"/>',
    create: '<path d="M12 3 20 7.5v9L12 21 4 16.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    flag: '<path d="M5.5 21V4M5.5 4.5h11.5l-2.2 4 2.2 4H5.5"/>'
  };
  const sideSvg = k => `<svg class="si" viewBox="0 0 24 24" aria-hidden="true">${SIDE_IC[k]}</svg>`;
  /** the left side (Roblox's): your card, then your pages; the Owner's and admins' under Staff. Logged out: none. On a
      narrow window it's a drawer (the top bar's ☰) with the top bar's own links at its top (CSS .stop) */
  function side(me) {
    const el = $('#side');
    document.body.classList.toggle('has-side', !!me);
    if (!el) return;
    if (!me) { el.innerHTML = ''; document.body.classList.remove('side-on'); return; }
    const L = (href, label, k, ic) => `<a href="${href}"${k && k === active ? ' class="on" aria-current="page"' : ''}>${sideSvg(ic)}<span>${label}</span></a>`;
    const role = me.role === 'owner' ? 'Owner' : me.role === 'admin' ? 'Admin' : '';
    el.innerHTML = `<a class="card" href="${profUrl(me.name, me.id)}"><img class="av" alt="" src="/pic/${encodeURIComponent(me.name.toLowerCase())}/head.png" data-fb="0">`
      + `<div class="nm"><b>${esc(me.dn || me.name)}</b><span>@${esc(me.name)}</span>${role ? `<i class="chip ${me.role}">${role}</i>` : ''}</div></a>`
      + `<nav class="sl" aria-label="Your pages"><div class="stop">${L('/play', 'Play', '', 'play')}${L('/private-server', 'Private Server', 'ps', 'server')}`
      + `${me.role ? L('/create', 'Create', 'create', 'create') : ''}<hr></div>`
      + L('/home', 'Home', 'home', 'home') + L(profUrl(me.name, me.id), 'Profile', 'me', 'profile') + L('/friends', 'Friends', 'friends', 'friends')
      + L('/my/avatar', 'Avatar', 'avatar', 'avatar') + L('/account', 'Account', 'account', 'account')
      + (me.role ? `<div class="sh">Staff</div>${L('/bans', 'Bans', 'bans', 'ban')}${L('/reports', 'Reports', 'reports', 'flag')}` : '') + `</nav>`;
    fallbacks(el);
    invDraw();
  }
  /** the top bar's search (Roblox's, for players): as you type, the first few players whose username
      or display name starts with it; Enter or "See all": the search page. Arrow keys pick one */
  function searchBar(form) {
    const inp = $('input', form), drop = $('.sdrop', form);
    let seq = 0, timer = 0, hi = -1, lastQ = null;
    const clean = () => inp.value.trim().replace(/\s+/g, ' ').slice(0, 20);
    const all = q => '/search?q=' + encodeURIComponent(q);
    const close = () => { drop.classList.add('hidden'); hi = -1; mark(); };
    function mark() { $$('a', drop).forEach((a, i) => a.classList.toggle('hi', i === hi)); }
    function show(q, res) {
      hi = -1;
      drop.innerHTML = (res.length ? res.map(c => `<a href="${profUrl(c.n, c.id)}" role="option">${avatar(c)}<div class="nm"><b>${esc(nameOf(c))}</b><span>@${esc(c.n)}${c.fr ? ' · Friend' : ''}</span></div></a>`).join('')
        : `<div class="none">No players found for “${esc(q)}”</div>`) + `<a class="all" href="${all(q)}" role="option">See all results for “${esc(q)}”</a>`;
      fallbacks(drop, res);
      drop.classList.remove('hidden');
    }
    async function ask() {
      const q = clean();
      if (!q) { lastQ = null; close(); return; }
      if (q === lastQ) { drop.classList.remove('hidden'); return; }
      const n = ++seq;
      const r = await call('search', { q, n: 6 });
      if (n !== seq || clean() !== q || document.activeElement !== inp) return;     // (typed on, or left, meanwhile)
      lastQ = q;
      show(q, r.ok ? r.res : []);
    }
    inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(ask, 140); });
    inp.addEventListener('focus', () => { if (clean()) ask(); });
    inp.addEventListener('keydown', e => {
      const n = $$('a', drop).length;
      if (e.key === 'Escape') { close(); inp.blur(); return; }
      if (drop.classList.contains('hidden') || !n) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); hi = hi + 1 >= n ? -1 : hi + 1; mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = hi - 1 < -1 ? n - 1 : hi - 1; mark(); }
      else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); location.href = $$('a', drop)[hi].getAttribute('href'); }
    });
    form.addEventListener('submit', e => { e.preventDefault(); const q = clean(); if (q) location.href = all(q); });
    form.close = close;
  }
  // (a click anywhere else closes the search's list: one listener, as the top bar is drawn again)
  document.addEventListener('pointerdown', e => { const f = $('#nav .srch'); if (f && f.close && !f.contains(e.target)) f.close(); });
  function drawer(on) {
    document.body.classList.toggle('side-on', on);
    const b = $('#nav .burger');
    if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  document.addEventListener('click', e => {
    if (e.target.closest('.burger')) drawer(!document.body.classList.contains('side-on'));
    else if (document.body.classList.contains('side-on') && e.target.closest('.side-dim, .side a')) drawer(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('side-on')) drawer(false); });
  function frame() {
    $('#site').innerHTML = `<header class="nav" id="nav"></header><div class="shell"><aside class="side" id="side"></aside><main id="page"><div class="spin"></div></main></div>`
      + `<div class="side-dim"></div><div id="ipops"></div><div id="toast"></div>`;
    nav();
  }

  // ---------------------------------------------------------------- party invites (server.js partyWebInvite)
  /* A friend invited you to their party from the game while you weren't in it (their call, 2026-12-17: Roblox's
     invite for someone who isn't in the game goes to the web). It shows on Home (Party Invites) with a count on
     the Home link, and pops up in the bottom corner of any other page as it comes. JOIN opens the game in their server
     and party (/play?pjoin=: net.js where, server.js partyWebAccept); the cross says no (their game hears). The
     server is asked every 20 s while the page is in view */
  const inv = { list: [], seen: new Set() };
  function invRow(c, i, pop) {
    const left = Math.max(1, Math.ceil(c.ms / 60000));
    return `<div class="${pop ? 'ipop' : 'li inv'}" style="--i:${i}" data-inv="${esc(c.n)}">${avatar(c)}<div class="nm">`
      + `<span class="it"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a> invited you to their party!</span>`
      + `<span>@${esc(c.n)} · ${c.on ? `${esc(ago(c.at))} · ${left} min left` : 'Not in the game any more'}</span></div>`
      + (c.on ? `<a class="btn sm" href="/play?pjoin=${encodeURIComponent(c.n)}">JOIN</a>` : '')
      + `<button class="btn sm dark x" data-invno="${esc(c.n)}" title="Decline" aria-label="Decline">✖</button></div>`;
  }
  /** the count on Home, Home's panel */
  function invDraw() {
    const a = $('#side a[href="/home"]'), n = inv.list.length;
    if (a) {
      let d = $('.dot', a);
      if (!n) { if (d) d.remove(); } else { if (!d) { d = document.createElement('span'); d.className = 'dot'; a.appendChild(d); } d.textContent = n; }
    }
    const box = $('#invs');
    if (!box) return;
    box.hidden = !n;
    box.innerHTML = n ? `<h2>Party Invites <span class="c">${n}</span></h2><div class="list">${inv.list.map((c, i) => invRow(c, i)).join('')}</div>` : '';
    fallbacks(box, inv.list);
  }
  function invPop(c) {
    const box = $('#ipops');
    if (!box || box.children.length >= 3) return;
    const w = document.createElement('div');
    w.innerHTML = invRow(c, 0, true);
    const card = w.firstChild;
    box.appendChild(card);
    fallbacks(card, [c]);
    setTimeout(() => invUnpop(card), Math.min(c.ms, 60000));
  }
  function invUnpop(card) { if (!card.isConnected || card.classList.contains('out')) return; card.classList.add('out'); setTimeout(() => card.remove(), 230); }
  async function invPoll() {
    if (!tok.get() || document.hidden) return;
    const r = await call('invites');
    if (!r.ok) return;
    inv.list = Array.isArray(r.l) ? r.l : [];
    for (const c of inv.list) {
      const k = c.n + ':' + c.at;
      if (inv.seen.has(k)) continue;
      inv.seen.add(k);
      if (active !== 'home') invPop(c);          // (Home has them in its panel)
    }
    invDraw();
  }
  // (the cross: no, on Home or a pop-up)
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-invno]');
    if (!b) return;
    const n = b.dataset.invno;
    b.disabled = true;
    await call('invno', { n });
    inv.list = inv.list.filter(c => c.n !== n);
    $$('[data-inv]').forEach(el => { if (el.dataset.inv === n) { if (el.classList.contains('ipop')) invUnpop(el); else el.remove(); } });
    invDraw();
    toast('Invite declined.');
  });
  /** who you are, for a page that needs it: a login this browser has but the game never noted
      down (bloxarena.who) is asked of the server once */
  async function ensureWho() {
    if (!tok.get()) return null;
    const w = who();
    if (w && w.name) return w;
    const r = await call('acct');
    if (r.ok && r.card) { setWho({ name: r.card.n, dn: r.card.dn, id: r.card.id, role: r.role }); nav(); return who(); }
    if (r.out) tok.drop();
    return null;
  }
  function title(t) { document.title = t ? t + ' · ' + TITLE : TITLE; }
  /** a page that needs you logged in: the login form instead */
  function needLogin(text) {
    page().innerHTML = `<div class="panel hero"><h1>Log in first</h1><div class="sub">${esc(text || 'This page is for your account.')}</div>`
      + `<div class="row" style="justify-content:center"><a class="btn big" href="/login?next=${encodeURIComponent(here())}">LOG IN</a>`
      + `<a class="btn big dark" href="/signup?next=${encodeURIComponent(here())}">SIGN UP</a></div></div>`;
  }
  /** this page's address (for coming back to it after logging in) */
  function here() { return location.pathname + location.search; }
  /** where to go after logging in or signing up: ?next= (a page of this site only), else /home */
  function nextPage() {
    const next = new URLSearchParams(location.search).get('next');
    return next && /^\/[\w\-/]*(\?[\w=&%.\-]*)?$/.test(next) && !/^\/(login|signup)\b/.test(next) ? next : '/home';
  }

  // ---------------------------------------------------------------- / and /home
  /** the front page: logged out, Roblox's landing (sign up right there); logged in, your home */
  async function home() {
    title('Home');
    const me = await ensureWho();
    if (!me) {
      page().innerHTML = `<div class="land"><div class="hero"><h1>${TITLE}</h1><div class="sub">Rounds of 1v1 to FFA, right in your browser.</div>`
        + `<a class="btn big dark" href="/play">PLAY AS A GUEST</a></div>`
        + signupForm('Sign up and start playing') + `</div>`;
      wireSignup($('form', page()), '/home');
      return;
    }
    if (location.pathname !== '/home') history.replaceState(null, '', '/home');     // (Roblox's: you're home)
    const r = await call('friends');
    if (r.out) { tok.drop(); nav(); return home(); }
    const f = r.ok ? r.f : [], on = f.filter(x => x.on), reqs = r.ok ? r.i.length : 0;
    page().innerHTML = `<div class="panel"><div class="row"><div class="grow"><h1>Hello, ${esc(me.dn || me.name)}!</h1><div class="sub">@${esc(me.name)}</div></div>`
      + `<a class="btn big" href="/play">PLAY</a></div></div>`
      + '<div class="panel" id="invs" hidden></div>'
      + `<div class="cards">`
      + `<a class="panel card" style="--i:1" href="${profUrl(me.name, me.id)}"><b>Profile</b><span>What everyone sees of you</span></a>`
      + `<a class="panel card" style="--i:2" href="/friends"><b>Friends${reqs ? `<span class="dot">${reqs}</span>` : ''}</b><span>${f.length} friend${f.length === 1 ? '' : 's'} · ${on.length} online</span></a>`
      + `<a class="panel card" style="--i:3" href="/private-server"><b>Private Server</b><span>${r.ok && r.ps ? esc(r.ps.name) + (r.ps.on ? '' : ' (closed)') : 'Free: only who you choose'}</span></a>`
      + `<a class="panel card" style="--i:4" href="/my/avatar"><b>Avatar</b><span>Your character's look</span></a>`
      + `<a class="panel card" style="--i:5" href="/account"><b>Account</b><span>Display name, password, privacy</span></a></div>`
      + `<div class="panel" style="--i:6"><h2>Friends Online <span class="c">${on.length}</span></h2>`
      + (on.length ? `<div class="list">${on.map((c, i) => friendRow(c, i, true)).join('')}</div>` : '<div class="empty">None of your friends are playing right now.</div>') + '</div>';
    fallbacks(page(), f);
    invDraw();
  }
  /** a friend in a list: their picture, name, where they are; Join */
  function friendRow(c, i, joinOnly) {
    const here = c.on && c.on.r;
    return `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a>`
      + `<span${c.on ? ' class="on"' : ''}>@${esc(c.n)} · ${esc(where(c.on))}</span></div>`
      + (here ? `<a class="btn sm" href="/play?join=${encodeURIComponent(c.n)}">JOIN</a>` : '')
      + (joinOnly ? '' : `<button class="btn sm dark" data-unf="${esc(c.n)}">UNFRIEND</button>`) + '</div>';
  }

  // ---------------------------------------------------------------- /login
  function login() {
    title('Log In');
    const back = nextPage();
    page().innerHTML = `<form class="panel login" autocomplete="on"><h1>Log In</h1>`
      + `<label class="f">Username<input type="text" name="u" maxlength="20" autocomplete="username" value="${esc(lsGet('bloxarena.last') || '')}"></label>`
      + `<label class="f">Password<input type="password" name="p" maxlength="200" autocomplete="current-password"></label>`
      + `<label class="chk"><input type="checkbox" name="k" checked> Keep me logged in</label>`
      + `<div class="err"></div><button class="btn big" type="submit">LOG IN</button>`
      + `<div class="muted">No account yet? <a href="/signup${location.search}">Sign up</a>.</div></form>`;
    const f = $('form', page()), btn = $('button', f);
    (f.u.value ? f.p : f.u).focus();
    f.onsubmit = busy(btn, async () => {
      $('.err', f).textContent = '';
      const r = await call('login', { name: f.u.value.trim(), pass: f.p.value });
      if (!r.ok || !r.token) { $('.err', f).textContent = r.error || 'That didn\'t work.'; return; }
      tok.set(r.token, f.k.checked);
      setWho(r);
      if (r.theme) setTheme(r.theme);          // (the account's, picked in another browser)
      lsSet('bloxarena.last', r.name);
      location.href = back;
    });
  }

  // ---------------------------------------------------------------- /signup
  /* Sign up on the website (their ask, 2026-12-10), then you're logged in (here and in the game: the
     same login). The same boxes as the game's own sign-up (their ask, 2026-12-10: "can't just be
     username and password"): a username, a display name (empty: the username), a password and the
     password again. The rules are the server's (badName, badDisplayName, badPass), said as you type */
  function checkName(n) {
    if (!n) return '';
    if (n.length < 3 || n.length > 20) return 'Usernames must be 3 to 20 characters.';
    if (!/^[A-Za-z0-9_]+$/.test(n)) return 'Only letters, numbers and _ are allowed.';
    if (n[0] === '_' || n[n.length - 1] === '_') return 'Usernames can\'t start or end with _.';
    if ((n.match(/_/g) || []).length > 1) return 'Usernames can have at most one _.';
    return '';
  }
  function checkDn(n) {
    if (!n) return '';
    if (n.length < 3 || n.length > 20) return 'Display names must be 3 to 20 characters.';
    if (!/^[A-Za-z0-9_ ]+$/.test(n)) return 'Display names can only have letters, numbers, _ and spaces.';
    if (!/[A-Za-z0-9]/.test(n)) return 'A display name needs a letter or a number.';
    return '';
  }
  function checkPass(p, n) {
    if (!p) return '';
    if (p.length < 8) return 'Passwords must be at least 8 characters.';
    if (n && p.toLowerCase() === n.toLowerCase()) return 'Your password can\'t be your username.';
    if (/^(.)\1+$/.test(p)) return 'That password is too easy to guess.';
    return '';
  }
  function signupForm(head) {
    return `<form class="panel login su" autocomplete="on" novalidate><h1>${esc(head || 'Sign Up')}</h1>`
      + `<label class="f">Username<input type="text" name="u" maxlength="20" autocomplete="username" spellcheck="false" placeholder="Don't use your real name"><span class="hint" data-for="u">3 to 20 letters, numbers and one _. It can't be changed later.</span></label>`
      + `<label class="f"><span>Display Name <em>(optional)</em></span><input type="text" name="dn" maxlength="20" autocomplete="nickname" spellcheck="false" placeholder="What everyone sees in the game"><span class="hint" data-for="dn">3 to 20 letters, numbers, _ or spaces. Empty: your username. You can change it later.</span></label>`
      + `<label class="f">Password<input type="password" name="p" maxlength="200" autocomplete="new-password" placeholder="At least 8 characters"><span class="hint" data-for="p"></span></label>`
      + `<label class="f">Confirm Password<input type="password" name="p2" maxlength="200" autocomplete="new-password" placeholder="The same password again"><span class="hint" data-for="p2"></span></label>`
      + `<label class="chk"><input type="checkbox" name="k" checked> Keep me logged in</label>`
      + `<div class="err"></div><button class="btn big" type="submit">SIGN UP</button>`
      + `<div class="muted">Already have an account? <a href="/login${location.search}">Log in</a>.</div></form>`;
  }
  function wireSignup(f, back) {
    const btn = $('button', f), hint = k => $(`.hint[data-for="${k}"]`, f);
    const nameHint = hint('u').textContent, dnHint = hint('dn').textContent;
    const dnOf = () => f.dn.value.trim().replace(/\s+/g, ' ');           // (as the server takes it)
    const show = () => {
      const en = checkName(f.u.value.trim()), ed = checkDn(dnOf()), ep = checkPass(f.p.value, f.u.value.trim());
      const e2 = f.p2.value && f.p2.value !== f.p.value ? "The passwords don't match." : '';
      hint('u').textContent = en || nameHint; hint('u').classList.toggle('bad', !!en);
      hint('dn').textContent = ed || dnHint; hint('dn').classList.toggle('bad', !!ed);
      hint('p').textContent = ep; hint('p').classList.toggle('bad', !!ep);
      hint('p2').textContent = e2; hint('p2').classList.toggle('bad', !!e2);
      return !en && !ed && !ep && !e2 && f.u.value.trim() && f.p.value;
    };
    f.u.oninput = f.dn.oninput = f.p.oninput = f.p2.oninput = show;
    f.onsubmit = busy(btn, async () => {
      $('.err', f).textContent = '';
      if (!f.u.value.trim()) { $('.err', f).textContent = 'Pick a username.'; f.u.focus(); return; }
      if (!f.p.value) { $('.err', f).textContent = 'Pick a password.'; f.p.focus(); return; }
      if (!f.p2.value) { $('.err', f).textContent = 'Type your password again to confirm it.'; f.p2.focus(); return; }
      if (!show()) return;
      const r = await call('signup', { name: f.u.value.trim(), dn: dnOf(), pass: f.p.value });
      if (!r.ok || !r.token) { $('.err', f).textContent = r.error || 'That didn\'t work.'; return; }
      tok.set(r.token, f.k.checked);
      setWho(r);
      lsSet('bloxarena.last', r.name);
      location.href = back;
    });
  }
  async function signup() {
    title('Sign Up');
    if (await ensureWho()) { location.replace(nextPage()); return; }       // (logged in already)
    page().innerHTML = signupForm();
    wireSignup($('form', page()), nextPage());
    $('form', page()).u.focus();
  }

  // ---------------------------------------------------------------- /share (a private server's link)
  /* A link someone shared opens here first, then JOIN takes you into the game (their ask, 2026-12-10:
     a link goes to the website before the game, as Roblox's do). /?ps= is the old form of the link */
  async function share(code) {
    title('Private Server');
    const bad = text => { page().innerHTML = `<div class="panel hero"><h1>Link not working</h1><div class="sub">${esc(text)}</div><a class="btn" href="/home">HOME</a></div>`; };
    if (!/^[0-9a-f]{32}$/.test(code || '')) return bad('That isn\'t a private server link.');
    const [r, me] = await Promise.all([call('psinfo', { code }), ensureWho()]);
    if (!r.ok) return bad(r.error || 'That private server link doesn\'t work any more: ask for a new one.');
    const o = r.owner;
    page().innerHTML = `<div class="panel hero share"><div class="lock"><svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zm2 0h6V7a3 3 0 0 0-6 0z"/></svg></div>`
      + `<h1>${esc(r.name)}</h1><div class="sub">A private server by <a href="${profUrl(o.n, o.id)}">${esc(nameOf(o))}</a> (@${esc(o.n)})</div>`
      + `<div class="row" style="justify-content:center">${avatar(o)}</div>`
      + (r.on ? `<a class="btn big" href="/play?ps=${code}">JOIN</a>` : `<div class="empty">It's closed right now: its owner turned Allow Joining off.</div>`)
      + (me ? '' : `<div class="muted">You can join as a guest, or <a href="/login?next=${encodeURIComponent(here())}">log in</a> / <a href="/signup?next=${encodeURIComponent(here())}">sign up</a> first to join as you.</div>`)
      + `</div>`;
    fallbacks(page(), [o]);
  }
  /** an old join link (/?join=<username>): their profile, where JOIN is (for friends) */
  function joinLink(name) {
    if (!/^\w{1,20}$/.test(name || '')) { location.replace('/home'); return; }
    location.replace('/profile/' + encodeURIComponent(name));
  }

  // ---------------------------------------------------------------- /users/<id>/profile (/profile/<name>)
  /** a player's profile (q: {id} or {name}) */
  async function profile(q) {
    title(q.name || 'Profile');
    const r = await call('profile', q);
    if (!r.ok) {
      page().innerHTML = `<div class="panel hero"><h1>Not found</h1><div class="sub">${esc(r.error || 'No player has that username.')}</div><a class="btn" href="/home">HOME</a></div>`;
      return;
    }
    const c = r.card, rel = r.rel, self = rel === 'self';
    title(nameOf(c));
    // (found by username: the address becomes the User ID one, as Roblox's)
    if (c.id && location.pathname !== profUrl(c.n, c.id)) history.replaceState(null, '', profUrl(c.n, c.id));
    if (self) {
      setWho({ name: c.n, dn: c.dn, id: c.id, dnNext: (who() || {}).dnNext, role: r.mod ? r.mod.me : null });
      if (active !== 'me') { active = 'me'; nav(); }
    }
    const online = r.on !== undefined ? (r.on ? `<span class="tag on">${esc(where(r.on).toUpperCase())}</span>` : `<span class="tag">OFFLINE</span>`) : '';
    const md = r.mod || null;           // (to an admin: roles, whether they're in the game, their ban)
    page().innerHTML = `<div class="panel prof">${avatar(c, true)}<div class="info">`
      + `<div><h1>${esc(nameOf(c))}</h1><div class="sub">@${esc(c.n)}</div></div>`
      + `<div class="tags"><span class="tag lv">LEVEL ${num(c.lv)}</span>${c.prem ? '<span class="tag prem">PREMIUM</span>' : ''}${online}`
      + (md && md.r ? `<span class="tag adm">${md.r === 'owner' ? 'OWNER' : 'ADMIN'}</span>` : '') + (md && md.ban ? '<span class="tag ban">BANNED</span>' : '') + `</div>`
      + `<div class="meta"><span>Friends</span><span>${num(r.nf)}</span><span>Joined</span><span>${date(c.at)}</span>`
      + `<span>User ID</span><span>${num(c.id)}</span>${r.on === undefined || !r.on ? `<span>Last online</span><span>${c.seen ? ago(c.seen) : '—'}</span>` : ''}</div>`
      + (md && md.ban ? `<div class="bannote">${banText(md.ban)}</div>` : '')
      + `<div class="row" id="acts"></div></div></div>`
      + `<div class="panel" style="--i:1"><h2>About</h2><div id="about"></div></div>`
      + `<div class="panel" style="--i:2"><h2>Stats</h2><div class="stats">`
      + [[c.w, 'Wins'], [c.k, 'Eliminations'], [c.m, 'Matches'], [c.sk, 'Win streak'], [c.bs, 'Best streak'], [c.wn, 'Wraps']]
        .map(([v, l]) => `<div class="stat"><b>${num(v)}</b><span>${l}</span></div>`).join('') + `</div></div>`
      + `<div class="panel" style="--i:3"><h2>Friends <span class="c">${num(r.nf)}</span></h2>`
      + (r.fr.length ? `<div class="fgrid">${r.fr.map(f => `<a class="fcell" href="${profUrl(f.n, f.id)}">${avatar(f)}<span>${esc(nameOf(f))}</span></a>`).join('')}</div>`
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
    if (rel === 'self') h = `<a class="btn" href="/play">EDIT AVATAR IN GAME</a><a class="btn dark" href="/account">ACCOUNT SETTINGS</a>`;
    else {
      if (rel === 'friend') h += (r.on && r.on.r ? `<a class="btn" href="/play?join=${encodeURIComponent(c.n)}">JOIN</a>` : '') + B('unf', 'dark', 'UNFRIEND');
      else if (rel === 'out') h += B('cancel', 'dark', 'REQUEST SENT');
      else if (rel === 'in') h += B('acc', '', 'ACCEPT FRIEND') + B('dec', 'pink', 'DECLINE');
      else if (rel !== 'blocked') h += B('add', '', 'ADD FRIEND');
      h += rel === 'blocked' ? B('unblock', 'dark', 'UNBLOCK') : B('block', 'pink', 'BLOCK');
    }
    // the Owner's and admins': Kick (in the game now), Ban (or their ban: Change it, Unban); the Owner's
    // Make Admin and Send Cubes
    const md = r.mod;
    if (md && rel !== 'self') {
      if (md.can) h += (md.ing ? B('kick', 'orange', 'KICK') : '') + (md.ban ? B('banedit', 'blue', 'CHANGE BAN') + B('unban', '', 'UNBAN') : B('ban', 'red', 'BAN'));
      if (md.me === 'owner') h += B('admin', 'gold', md.r === 'admin' ? 'REMOVE ADMIN' : 'MAKE ADMIN') + B('cubes', 'purple', 'SEND CUBES') + B('credit', 'green', 'SEND CREDIT');
    }
    // (the Owner's own page: Send Cubes to themselves, server.js gift)
    if (md && rel === 'self' && md.me === 'owner') h += B('cubes', 'purple', 'SEND CUBES');
    el.innerHTML = h;
    const redo = async (res, ok) => { if (said(res, ok)) profile(c.id ? { id: c.id } : { name: c.n }); };
    const again = () => profile(c.id ? { id: c.id } : { name: c.n }), t = { name: c.n, dn: nameOf(c), self: rel === 'self' };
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
      if (k === 'kick' || k === 'ban') b.onclick = () => modBox(k, t, null, again);
      else if (k === 'banedit') b.onclick = () => modBox('edit', t, md.ban, again);
      else if (k === 'unban') twice(b, 'UNBAN? CLICK AGAIN', () => call('unban', { id: md.ban.id }).then(x => redo(x, nameOf(c) + ' can play again')));
      else if (k === 'admin') twice(b, md.r === 'admin' ? 'REMOVE? CLICK AGAIN' : 'MAKE ADMIN? CLICK AGAIN',
        () => call('setadmin', { name: c.n, on: md.r === 'admin' ? 0 : 1 }).then(x => redo(x, md.r === 'admin' ? nameOf(c) + ' isn\'t an admin any more' : nameOf(c) + ' is an admin now')));
      else if (k === 'cubes') b.onclick = () => cubesBox(t);
      else if (k === 'credit') b.onclick = () => creditBox(t);
      else if (k === 'unf') twice(b, 'UNFRIEND? CLICK AGAIN', () => call('fdel', { name: c.n }).then(x => redo(x, 'Unfriended')));
      else if (k === 'block') twice(b, 'BLOCK? CLICK AGAIN', () => call('block', { name: c.n, on: 1 }).then(x => redo(x, 'Blocked')));
      else b.onclick = busy(b, act[k]);
    });
  }

  // ---------------------------------------------------------------- the Owner's and admins' (server.js roleOf)
  /* Their ask (2026-12-13): an admin's Ban on a profile opens the game's box (admin.js): the reason, how
     long (years down to seconds; every box at 0: for good), Cancel and Ban, an X at its top right; Kick too
     when they're in the game. /bans: every ban, who made it, why, from when until when; Change and Unban */
  const UNITS = [['y', 'Years', 31536000, 100], ['mo', 'Months', 2592000, 1200], ['w', 'Weeks', 604800, 5200], ['d', 'Days', 86400, 36500],
    ['h', 'Hours', 3600, 99999], ['m', 'Minutes', 60, 99999], ['s', 'Seconds', 1, 99999]];
  const BAN_MAX = 100 * 31536000;
  const X_SVG = '<svg viewBox="0 0 24 24"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';
  const when = ms => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  function lenWords(sec) {
    const out = [];
    for (const [, nm, u] of UNITS) { const k = Math.floor(sec / u); sec -= k * u; if (k > 0) out.push(`${k.toLocaleString()} ${(k === 1 ? nm.slice(0, -1) : nm).toLowerCase()}`); }
    return out.slice(0, 2).join(', ') || '0 seconds';
  }
  /** a ban in a line: until when (or for good), who by, why */
  function banText(b) {
    return (b.until ? `Banned until <b>${esc(when(b.until))}</b>` : 'Banned <b>for good</b>') + ` by <b>${esc(b.byDn || b.by)}</b> on ${esc(when(b.at))}`
      + (b.why ? `<br>Reason: ${esc(b.why)}` : '');
  }
  /** a box in the middle of the page: an X at its top right; a click off it, or Esc, closes it */
  function modal(html, cls) {
    closeModal();
    const ov = document.createElement('div');
    ov.className = 'mod'; ov.id = 'mod';
    ov.innerHTML = `<div class="panel mbox ${cls || ''}" role="dialog" aria-modal="true"><button class="mx" data-x aria-label="Close">${X_SVG}</button>${html}</div>`;
    document.body.appendChild(ov);
    let downOff = false;
    ov.addEventListener('mousedown', e => { downOff = e.target === ov; });
    ov.addEventListener('click', e => { if (e.target === ov && downOff) closeModal(); downOff = false; });
    $$('[data-x]', ov).forEach(b => { b.onclick = closeModal; });
    return $('.mbox', ov);
  }
  function closeModal() { const m = $('#mod'); if (m) m.remove(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#mod')) closeModal(); });
  /** Kick, Ban, or Change a ban (b): t = { name: their username, dn: their name }; done: after it worked */
  function modBox(kind, t, b, done) {
    const ban = kind !== 'kick', edit = kind === 'edit';
    const go = kind === 'kick' ? ['orange', 'KICK'] : edit ? ['blue', 'SAVE'] : ['red', 'BAN'];
    const box = modal(`<h2>${kind === 'kick' ? 'Kick ' + esc(t.dn) : edit ? 'Change ' + esc(t.dn) + '\'s Ban' : 'Ban ' + esc(t.dn)}</h2>`
      + `<div class="sub">${t.name ? '@' + esc(t.name) : 'Guest'}${edit ? ' · banned ' + esc(when(b.at)) + ' by ' + esc(b.byDn || b.by) : ''}</div>`
      + `<label class="f">Reason<textarea maxlength="200" rows="3" placeholder="Why${kind === 'kick' ? ' kick them' : ' ban them'}? They'll see this."></textarea></label>`
      + (ban ? `<label class="f">${edit ? 'Ban length, from when it started' : 'Ban length'}</label><div class="mlen">`
        + UNITS.map(([k, nm]) => `<label><input type="text" inputmode="numeric" maxlength="5" value="0" data-u="${k}" autocomplete="off">${nm}</label>`).join('') + `</div><div class="msum"></div>` : '')
      + `<div class="err"></div><div class="macts"><button class="btn dark" data-x>CANCEL</button><button class="btn ${go[0]}" data-go>${go[1]}</button></div>`, ban ? 'wide' : '');
    $$('[data-x]', box).forEach(x => { x.onclick = closeModal; });
    const why = $('textarea', box), ins = $$('.mlen input', box), sum = $('.msum', box), err = $('.err', box), btn = $('[data-go]', box);
    if (edit) {
      why.value = b.why || '';
      let left = b.until ? Math.max(0, Math.round((b.until - b.at) / 1000)) : 0;
      for (const [k, , u] of UNITS) { const q = Math.floor(left / u); left -= q * u; ins.find(i => i.dataset.u === k).value = String(q); }
    }
    const lenS = () => { let x = 0; for (const [k, , u, max] of UNITS) x += Math.min(max, Math.floor(+ins.find(i => i.dataset.u === k).value || 0)) * u; return x > BAN_MAX ? null : x; };
    const sumUp = () => {
      if (!sum) return;
      const x = lenS(), from = edit ? b.at : Date.now();
      sum.classList.toggle('perm', x === 0); sum.classList.toggle('bad', x === null);
      sum.textContent = x === null ? 'That\'s longer than a ban can be (100 years).' : x === 0 ? 'Permanent: with every box at 0, the ban is for good.'
        : from + x * 1000 <= Date.now() ? lenWords(x) + ': that\'s over already, so saving ends the ban now.' : `${lenWords(x)} · ends ${when(from + x * 1000)}`;
    };
    for (const i of ins) {
      i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); sumUp(); });
      i.addEventListener('focus', () => i.select());
      i.addEventListener('blur', () => { if (!i.value) i.value = '0'; });
    }
    sumUp();
    btn.onclick = busy(btn, async () => {
      const dur = ban ? lenS() : 0;
      if (dur === null) { err.textContent = 'That\'s longer than a ban can be (100 years).'; return; }
      err.textContent = '';
      const body = edit ? { id: b.id, dur, why: why.value.trim() } : Object.assign({ name: t.name, why: why.value.trim() }, ban ? { dur } : {});
      const r = await call(edit ? 'banedit' : kind, body);
      if (r.out) { goLogin(); return; }
      if (!r.ok) { err.textContent = r.error || 'That didn\'t work.'; return; }
      closeModal();
      toast(kind === 'kick' ? 'You kicked ' + t.dn : edit ? t.dn + '\'s ban is changed' : 'You banned ' + t.dn + (r.ban && r.ban.until ? ' until ' + when(r.ban.until) : ' for good'));
      if (done) done();
    });
    why.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); btn.click(); } });
    why.focus();
  }
  /** the Owner's Send Credit: made for them, onto their account at once (server.js giftcredit; their ask, 2026-12-14) */
  function creditBox(t) {
    const box = modal(`<h2>Send ${esc(t.dn)} Credit</h2><div class="sub">As the Owner, yours has no end. It goes on their account at once, to spend in the game's Shop (an account holds at most $200).</div>`
      + `<div class="mamt"><input type="text" inputmode="numeric" maxlength="3" value="5" autocomplete="off"></div>`
      + `<div class="mq">${[1, 5, 10, 25, 50, 100].map(q => `<button class="btn sm dark" data-q="${q}">$${q}</button>`).join('')}</div>`
      + `<div class="err"></div><div class="macts"><button class="btn dark" data-x>CANCEL</button><button class="btn green" data-go>SEND</button></div>`);
    $$('[data-x]', box).forEach(x => { x.onclick = closeModal; });
    const inp = $('.mamt input', box), err = $('.err', box), btn = $('[data-go]', box);
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); });
    $$('[data-q]', box).forEach(q => { q.onclick = () => { inp.value = q.dataset.q; }; });
    btn.onclick = busy(btn, async () => {
      const k = Math.floor(+inp.value) || 0;
      if (k < 1) { err.textContent = 'Pick how many dollars.'; return; }
      const r = await call('giftcredit', { name: t.name, c: k * 100 });
      if (r.out) { goLogin(); return; }
      if (!r.ok) { err.textContent = r.error || 'That didn\'t work.'; return; }
      closeModal();
      toast(`Sent ${t.dn} $${k} of Credit`);
    });
    inp.focus(); inp.select();
  }
  /** the Owner's Send Cubes: free, to anyone (the game's Send Gift, server.js gift) */
  function cubesBox(t) {
    const box = modal(`<h2>Send ${t.self ? 'Yourself' : esc(t.dn)} Cubes</h2><div class="sub">As the Owner, yours are free. ${t.self ? 'You get them the next time you\'re' : 'They get them the next time they\'re'} in the game.</div>`
      + `<div class="mamt"><input type="text" inputmode="numeric" maxlength="7" value="100" autocomplete="off"></div>`
      + `<div class="mq">${[10, 100, 500, 1000, 10000, 100000].map(q => `<button class="btn sm dark" data-q="${q}">${q.toLocaleString()}</button>`).join('')}</div>`
      + `<div class="err"></div><div class="macts"><button class="btn dark" data-x>CANCEL</button><button class="btn purple" data-go>SEND</button></div>`);
    $$('[data-x]', box).forEach(x => { x.onclick = closeModal; });
    const inp = $('.mamt input', box), err = $('.err', box), btn = $('[data-go]', box);
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); });
    $$('[data-q]', box).forEach(q => { q.onclick = () => { inp.value = q.dataset.q; }; });
    btn.onclick = busy(btn, async () => {
      const k = Math.floor(+inp.value) || 0;
      if (k < 1) { err.textContent = 'Pick how many.'; return; }
      const r = await call('gift', { name: t.name, cubes: k });
      if (r.out) { goLogin(); return; }
      if (!r.ok) { err.textContent = r.error || 'That didn\'t work.'; return; }
      closeModal();
      toast(`Sent ${t.self ? 'yourself' : t.dn} ${k.toLocaleString()} cubes`);
    });
    inp.focus(); inp.select();
  }
  /** /bans: every ban on now, then the latest ones over (admins only) */
  let banTab = 'on';
  async function bansPage() {
    title('Bans');
    const me = await ensureWho();
    if (!me) { needLogin('The Bans page is for admins.'); return; }
    const r = await call('bans');
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel hero"><h1>Bans</h1><div class="sub">${esc(r.error || 'That didn\'t work.')}</div><a class="btn" href="/home">HOME</a></div>`; return; }
    const list = banTab === 'on' ? r.on : r.past, now = Date.now();
    const row = (b, i) => {
      const nm = b.n ? `<a href="${profUrl(b.n, b.uid)}">${esc(b.dn || b.n)}</a><span>@${esc(b.n)}</span>` : `<b>${esc(b.dn || 'Guest')}</b><span>Guest (by their device)</span>`;
      const end = b.off ? `Lifted by <b>${esc(b.off.byDn || b.off.by)}</b> · ${esc(when(b.off.at))}` : !b.until ? '<span class="perm">For good</span>'
        : b.until > now ? `Until <b>${esc(when(b.until))}</b> · ${esc(lenWords(Math.ceil((b.until - now) / 60000) * 60))} left` : `Ended ${esc(when(b.until))}`;
      return `<div class="li" style="--i:${Math.min(i, 12)}"><div class="nm">${nm}<span class="why">${b.why ? 'Reason: ' + esc(b.why) : 'No reason given'}</span>`
        + `<span>Banned by <b>${esc(b.byDn || b.by)}</b> · ${esc(when(b.at))}</span><span>${end}</span>`
        + (b.ed ? `<span>Changed by <b>${esc(b.ed.byDn || b.ed.by)}</b> · ${esc(when(b.ed.at))}</span>` : '') + `</div>`
        + (b.live ? `<div class="acts"><button class="btn sm blue" data-e="${b.id}">CHANGE</button><button class="btn sm" data-u="${b.id}">UNBAN</button></div>` : '') + `</div>`;
    };
    page().innerHTML = `<div class="panel"><h1>Bans</h1><div class="sub" style="margin:4px 0 14px">Every ban, who made it and why. Change a ban's length or reason, or lift it.</div>`
      + `<div class="tabs" style="margin-bottom:12px"><a href="#" data-t="on"${banTab === 'on' ? ' class="on"' : ''}>On now<span class="dot">${r.on.length}</span></a>`
      + `<a href="#" data-t="past"${banTab === 'past' ? ' class="on"' : ''}>Over</a></div>`
      + `<div class="list bl">${list.length ? list.map(row).join('') : `<div class="empty">${banTab === 'on' ? 'Nobody is banned.' : 'No bans are over yet.'}</div>`}</div></div>`;
    $$('[data-t]').forEach(a => { a.onclick = e => { e.preventDefault(); banTab = a.dataset.t; bansPage(); }; });
    $$('[data-e]').forEach(btn => { btn.onclick = () => { const b = r.on.find(x => x.id === +btn.dataset.e); if (b) modBox('edit', { name: b.n, dn: b.dn || b.n || 'Guest' }, b, bansPage); }; });
    $$('[data-u]').forEach(btn => twice(btn, 'SURE?', async () => {
      const b = r.on.find(x => x.id === +btn.dataset.u), x = await call('unban', { id: +btn.dataset.u });
      if (said(x, (b ? b.dn || b.n || 'Guest' : 'They') + ' can play again')) bansPage();
    }));
  }

  // ---------------------------------------------------------------- /search?q=
  /** the players a search found (Roblox's People results: a grid of cards) */
  async function search() {
    const q = (new URLSearchParams(location.search).get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    title(q ? `Search: ${q}` : 'Search');
    if (!q) {
      page().innerHTML = `<div class="panel hero"><h1>Search</h1><div class="sub">Type a player's username or display name in the search bar at the top.</div></div>`;
      const inp = $('#nav .srch input');
      if (inp) inp.focus();
      return;
    }
    const r = await call('search', { q, n: 30 });
    if (!r.ok) { page().innerHTML = `<div class="panel empty">${esc(r.error || 'The search didn\'t work.')}</div>`; return; }
    const res = r.res || [];
    page().innerHTML = `<div class="panel"><h1>Results for “${esc(q)}”</h1><div class="sub" style="margin-top:4px">${res.length ? `${res.length}${res.length >= 30 ? '+' : ''} player${res.length === 1 ? '' : 's'}` : 'No players found'}</div></div>`
      + `<div class="panel" style="--i:1">` + (res.length
        ? `<div class="pgrid">${res.map((c, i) => `<a class="pcard" style="--i:${i}" href="${profUrl(c.n, c.id)}">${avatar(c)}<b>${esc(nameOf(c))}</b><span>@${esc(c.n)}</span>`
          + (c.fr ? `<span class="${c.on && c.on.r ? 'on' : ''}">${esc(c.on ? where(c.on) : 'Friend · Offline')}</span>` : '') + `</a>`).join('')}</div>`
        : `<div class="empty">No player's username or display name starts with “${esc(q)}”. Check the spelling, or try fewer letters.</div>`) + `</div>`;
    fallbacks(page(), res);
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
        + (r.i.length ? `<div class="list">${r.i.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a>`
          + `<span>@${esc(c.n)} · ${ago(c.at)}</span></div><button class="btn sm" data-acc="${esc(c.n)}">ACCEPT</button><button class="btn sm pink" data-dec="${esc(c.n)}">DECLINE</button></div>`).join('')}</div>`
          : '<div class="empty">No friend requests.</div>')
        + `<h2 style="margin-top:18px">Sent <span class="c">${r.o.length}</span></h2>`
        + (r.o.length ? `<div class="list">${r.o.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a>`
          + `<span>@${esc(c.n)} · sent ${ago(c.at)}</span></div><button class="btn sm dark" data-cancel="${esc(c.n)}">CANCEL</button></div>`).join('')}</div>`
          : '<div class="empty">No requests waiting for an answer.</div>');
    } else {
      body = `<h2>Blocked <span class="c">${r.b.length}</span></h2>`
        + (r.b.length ? `<div class="list">${r.b.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a>`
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
        + (s.mem.length ? `<div class="list">${s.mem.map((c, i) => `<div class="li" style="--i:${i}">${avatar(c)}<div class="nm"><a href="${profUrl(c.n, c.id)}">${esc(nameOf(c))}</a><span>@${esc(c.n)}</span></div>`
          + `<button class="btn sm pink" data-del="${esc(c.n)}">REMOVE</button></div>`).join('')}</div>` : '<div class="empty">No members yet.</div>') + `</div>`;
    }
    h += `<div class="panel" style="--i:3"><h2>Private Servers You Can Join <span class="c">${r.can.length}</span></h2>`
      + (r.can.length ? `<div class="list">${r.can.map((x, i) => `<div class="li" style="--i:${i}">${avatar({ n: x.owner, c: x.c, pic: x.pic })}<div class="nm"><a href="${profUrl(x.owner, x.oid)}">${esc(x.name)}</a>`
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
    setWho({ name: c.n, dn: c.dn, id: c.id, dnNext: w ? w.dnNext : 0, role: r.role });
    if (!w || (w.role || null) !== (r.role || null)) nav();           // (made an admin, or not one now: the Bans link)
    const next = w && w.dnNext > Date.now() ? w.dnNext : 0;
    const pr = r.pr || { req: 1, join: 1 };
    page().innerHTML = `<div class="panel"><div class="row"><div class="grow"><h1>Account</h1><div class="sub">@${esc(c.n)}</div></div><button class="btn pink" id="out">LOG OUT</button></div>`
      + `<div class="meta" style="margin-top:14px"><span>Username</span><span>${esc(c.n)}</span><span>Display name</span><span>${esc(c.dn)}</span><span>User ID</span><span>${num(c.id)}</span>`
      + `<span>Joined</span><span>${date(c.at)}</span><span>Cubes</span><span>${num(r.cubes)}</span><span>Premium Pass</span><span>${c.prem || (r.paid && r.paid.prem) ? 'Yes' : 'No'}</span></div></div>`
      + (r.creditOn ? '<div class="panel" style="--i:1" id="cr"></div>' : '')
      + `<div class="panel" style="--i:1"><h2>Display Name</h2><div class="sub" style="margin-bottom:10px">What everyone sees in the game. You can change it once every 7 days${next ? `: next on ${date(next)}` : ''}.</div>`
      + `<form class="row" id="dn"><div class="grow"><input type="text" maxlength="20" value="${esc(c.dn)}"></div><button class="btn" type="submit">SAVE</button></form><div class="err" id="dn-e"></div></div>`
      + `<div class="panel" style="--i:2"><h2>Theme</h2><div class="opt"><div class="grow"><b>How this website looks</b><span>System follows your computer's light or dark mode</span></div>`
      + `<div class="seg" id="theme" role="radiogroup" aria-label="Theme">${THEMES.map(([k, l]) => `<button type="button" role="radio" data-t="${k}"${themeOf() === k ? ' class="on" aria-checked="true"' : ' aria-checked="false"'}>${l}</button>`).join('')}</div></div></div>`
      + `<div class="panel" style="--i:3" id="em"></div>`
      + `<div class="panel" style="--i:4" id="pwp"></div>`
      + `<div class="panel" style="--i:5"><h2>Privacy</h2>`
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
    if (r.theme && r.theme !== themeOf()) setTheme(r.theme);          // (the account's, picked in another browser)
    $$('#theme button').forEach(b => b.onclick = () => {
      setTheme(b.dataset.t, true);
      $$('#theme button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
    });
    const mail = { email: r.email, can: r.can, pend: r.pend };
    drawEmail(mail, c);
    drawPass(mail, c);
    drawCredit(r);
    // back from Stripe's page: the Credit is on its way (the webhook), so it's asked for until it's in
    if (r.creditOn && new URLSearchParams(location.search).get('paid') === '1') {
      history.replaceState(null, '', '/account');
      toast('Thank you! Your Credit arrives in a few seconds.');
      const was = r.credit | 0, until = Date.now() + 120000;
      const look = async () => {
        if (!$('#cr') || Date.now() > until) return;
        const x = await call('paid');
        if (x.ok && x.paid && (x.paid.cr | 0) !== was) { const y = await call('acct'); if (y.ok && $('#cr')) { drawCredit(y); toast('Credit added: you have ' + cents(y.credit) + '.'); } return; }
        setTimeout(look, 3000);
      };
      setTimeout(look, 2000);
    }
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

  /* Credit (their ask, 2026-12-09: Roblox's): money kept on the account, added here or in the game
     with a card on Stripe's page, spent in the game's Shop in one click. Its last lines under it */
  const cents = c => (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(2);
  function drawCredit(r) {
    const el = $('#cr');
    if (!el) return;
    const c = r.credit | 0, max = r.max || 20000, tx = Array.isArray(r.tx) ? r.tx : [];
    // (the Owner's has no end: ∞, nothing to add. Their ask, 2026-12-14)
    el.innerHTML = `<h2>Credit</h2><div class="cr-n${c < 0 && !r.inf ? ' neg' : ''}">${r.inf ? '∞' : cents(c)}</div>`
      + (r.inf ? '<div class="sub">As the Owner, your Credit has no end: everything in the game\'s Shop is yours for nothing. Send a player some with SEND CREDIT on their profile.</div>'
        : '<div class="sub">Money kept on your account: in the game\'s Shop, cube packs and the Premium Pass are yours in one click. It stays in Web Rivals: it can\'t be cashed out or moved to another account.</div>')
      + (r.inf ? '' : r.payOn ? `<div class="cr-add">${(r.add || []).map(n => `<button class="btn" data-n="${n}"${c + n > max ? ` disabled title="An account holds at most ${cents(max)}"` : ''}>ADD ${cents(n)}</button>`).join('')}</div>`
        : '<div class="sub" style="margin-top:12px">Adding Credit isn\'t switched on for this server yet.</div>')
      + '<div class="cr-h">History</div>'
      + (tx.length ? `<div class="cr-tx">${tx.map(t => `<span class="d">${date(t.at)}</span><span>${esc(t.what)}</span><span class="${t.n < 0 ? 'neg' : 'pos'}">${t.n < 0 ? '−' : '+'}${cents(Math.abs(t.n))}</span>`).join('')}</div>`
        : '<div class="sub">Nothing yet.</div>');
    $$('#cr .cr-add .btn').forEach(b => b.onclick = busy(b, async () => {
      const x = await call('addcredit', { n: +b.dataset.n, back: 'account' });
      if (x.out) { goLogin(); return; }
      if (!x.ok || !x.url) { toast(x.error || 'The payment page couldn\'t be opened: try again later.', true); return; }
      location.href = x.url;                    // (Stripe's page; it comes back to /account?paid=1)
    }));
  }

  /* The email (Roblox's way, their ask, 2026-12-09): add it and a 6-digit code goes to it; type the
     code in and it's verified. Only then can the password be changed, with another code sent to it
     right then. It shows hidden (c*****9@gmail.com): the whole address never comes back here */
  let typedMail = '';
  function drawEmail(st, c) {
    const el = $('#em');
    if (!el) return;
    const e = st.email, pend = st.pend && st.pend.why === 'link' ? st.pend : null;
    let h = `<h2>Email Address${e && e.ok ? ' <span class="ok-tag">✓ Verified</span>' : ''}</h2>`;
    if (e) h += `<div class="opt"><div class="grow"><b>${esc(e.m)}</b><span>${pend ? 'Changing it: the new one needs its code' : 'Your password can only be changed with a code sent to it'}</span></div>`
      + (st.can && !el.dataset.change && !pend ? `<button class="btn sm dark" id="em-ch">CHANGE EMAIL</button>` : '') + `</div>`;
    else h += `<div class="sub" style="margin-bottom:10px">Add your email to keep your account safe: you need a verified one to change your password.</div>`;
    if (!st.can) h += `<div class="muted" style="margin-top:6px">This server can't send emails yet${e ? '' : ', so an email can\'t be added for now'}.</div>`;
    else if (!e || el.dataset.change || pend) {
      h += `<form class="row" id="em-f" style="margin-top:10px"><div class="grow"><input type="email" name="a" maxlength="254" autocomplete="email" placeholder="${e ? 'Your new email' : 'you@example.com'}" value="${esc(typedMail)}"></div>`
        + (e ? `<div class="grow"><input type="password" name="o" maxlength="200" autocomplete="current-password" placeholder="Your password"></div>` : '')
        + `<button class="btn" type="submit">${pend ? 'SEND AGAIN' : 'SEND CODE'}</button></form>`;
    }
    if (pend) h += `<form class="row" id="em-c" style="margin-top:12px;align-items:flex-end"><div class="grow"><div class="sub" style="margin-bottom:6px">We emailed a 6-digit code to <b>${esc(pend.to)}</b>. It works for 15 minutes.</div>`
      + `<input type="text" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Code" style="max-width:180px;letter-spacing:4px;font-weight:800"></div>`
      + `<button class="btn" type="submit">VERIFY</button></form>`;
    h += `<div class="err" id="em-e"></div>`;
    el.innerHTML = h;
    const err = t => { $('#em-e').textContent = t || ''; };
    const again = x => { Object.assign(st, { email: x.email, can: x.can, pend: x.pend }); drawEmail(st, c); drawPass(st, c); };
    const ch = $('#em-ch');
    if (ch) ch.onclick = () => { el.dataset.change = '1'; drawEmail(st, c); const a = $('#em-f input[name=a]'); if (a) a.focus(); };
    const f = $('#em-f');
    if (f) f.onsubmit = busy($('button', f), async () => {
      err();
      typedMail = f.a.value.trim();
      if (!typedMail) { err('Type your email first.'); return; }
      const x = await call('email', { addr: typedMail, old: f.o ? f.o.value : undefined });
      if (x.out) { goLogin(); return; }
      if (!x.ok) { err(x.error); return; }
      toast('Code sent: check your email');
      again(x);
      const ci = $('#em-c input');
      if (ci) ci.focus();
    });
    const cf = $('#em-c');
    if (cf) cf.onsubmit = busy($('button', cf), async () => {
      err();
      const x = await call('emailok', { code: cf.c.value.trim() });
      if (x.out) { goLogin(); return; }
      if (!x.ok) { err(x.error); return; }
      typedMail = '';
      delete el.dataset.change;
      toast('Email verified!');
      again(x);
    });
  }
  /** the password: only with a verified email. A code goes to it, then the new password takes */
  function drawPass(st, c) {
    const el = $('#pwp');
    if (!el) return;
    if (!st.email || !st.email.ok) {
      el.innerHTML = `<h2>Password</h2><div class="sub">To change your password, add and verify your email first (above): the change needs a code sent to it, so only you can make it.</div>`;
      return;
    }
    const pend = st.pend && st.pend.why === 'pass' ? st.pend : null;
    el.innerHTML = `<h2>Password</h2><form class="login" id="pw" style="margin:0;max-width:420px">`
      + `<input type="text" name="u" value="${esc(c.n)}" autocomplete="username" hidden>`
      + `<label class="f">Current password<input type="password" name="o" autocomplete="current-password" maxlength="200"></label>`
      + `<label class="f">New password<input type="password" name="n" autocomplete="new-password" maxlength="200"></label>`
      + `<label class="f">New password again<input type="password" name="n2" autocomplete="new-password" maxlength="200"></label>`
      + `<label class="f" id="pw-cl"${pend ? '' : ' hidden'}><span>Code from your email <span class="muted" id="pw-to">${pend ? '(sent to ' + esc(pend.to) + ')' : ''}</span></span>`
      + `<input type="text" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" style="letter-spacing:4px;font-weight:800"></label>`
      + `<div class="err" id="pw-e"></div><div class="row"><button class="btn" type="submit">${pend ? 'CHANGE PASSWORD' : 'SEND CODE'}</button>`
      + `<span class="muted" id="pw-note">${pend ? '' : 'A code goes to ' + esc(st.email.m)}</span></div></form>`;
    const pw = $('#pw'), btn = $('button', pw);
    let sent = !!pend;
    pw.onsubmit = busy(btn, async () => {
      const e = $('#pw-e');
      e.textContent = '';
      if (!pw.o.value) { e.textContent = 'Type your current password.'; return; }
      if (!pw.n.value) { e.textContent = 'Type a new password.'; return; }
      if (pw.n.value !== pw.n2.value) { e.textContent = 'The new passwords don\'t match.'; return; }
      if (!sent) {
        const x = await call('passcode', { old: pw.o.value });
        if (x.out) { goLogin(); return; }
        if (!x.ok) { e.textContent = x.error || 'That didn\'t work.'; return; }
        sent = true;
        $('#pw-cl').hidden = false;
        $('#pw-to').textContent = x.pend ? '(sent to ' + x.pend.to + ')' : '';
        $('#pw-note').textContent = '';
        btn.textContent = 'CHANGE PASSWORD';
        toast('Code sent: check your email');
        pw.c.focus();
        return;
      }
      if (!/^\d{6}$/.test(pw.c.value.trim())) { e.textContent = 'Type the 6-digit code from the email.'; return; }
      const x = await call('pass', { old: pw.o.value, pass: pw.n.value, code: pw.c.value.trim() });
      if (x.out) { goLogin(); return; }
      if (!x.ok) {
        e.textContent = x.error || 'That didn\'t work.';
        if (/send a new one/.test(x.error || '')) { sent = false; btn.textContent = 'SEND CODE'; }
        return;
      }
      st.pend = null;
      toast('Password changed');
      drawPass(st, c);
    });
  }

  // ---------------------------------------------------------------- pages in files of their own
  /* Create (sitecreate.js) and the Avatar Editor (siteavatar.js) are big and only theirs: the server loads them on their
     pages only (server.js sitePage), before this; they put themselves in window.SitePages and get these to work with */
  const KIT = { call, esc, toast, said, busy, twice, page, title, ensureWho, needLogin, nav, here, who, setWho, avatar, fallbacks, profUrl, nameOf, tok, goLogin, modBox, when, $, $$ };
  function own(name, ...args) {
    const fn = window.SitePages && window.SitePages[name];
    if (!fn) { page().innerHTML = '<div class="panel empty">This page didn\'t load: reload it.</div>'; return null; }
    return fn(KIT, ...args);
  }

  // ---------------------------------------------------------------- which page
  function route() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    // (/ is the front page: logged in it becomes /home. An old link, /?ps= or /?join=, opens its page)
    const p = location.pathname.replace(/\/+$/, '') || '/', q = new URLSearchParams(location.search);
    const mi = /^\/users\/(\d{1,12})\/profile$/.exec(p), mn = /^\/profile\/(\w{1,20})$/.exec(p);
    const me = who();
    active = mi ? (me && +me.id === +mi[1] ? 'me' : '') : mn ? (me && me.name.toLowerCase() === mn[1].toLowerCase() ? 'me' : '')
      : p === '/home' || (p === '/' && !q.get('ps')) ? 'home' : p.startsWith('/friends') ? 'friends' : p === '/private-server' ? 'ps' : p === '/account' ? 'account'
      : p === '/login' ? 'login' : p === '/signup' ? 'signup' : p === '/search' ? 'search' : p === '/bans' ? 'bans' : p === '/reports' ? 'reports'
        : p.startsWith('/create') ? 'create' : p === '/my/avatar' ? 'avatar' : '';
    frame();
    // (party invites: now, every 20 s while the page is in view, and when it comes back into view)
    if (tok.get()) { invPoll(); setInterval(invPoll, 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) invPoll(); }); }
    const go = mi ? profile({ id: mi[1] }) : mn ? profile({ name: mn[1] }) : p === '/search' ? search()
      : p === '/friends' ? friends('friends') : p === '/friends/requests' ? friends('requests') : p === '/friends/blocked' ? friends('blocked')
      : p === '/private-server' ? privateServer() : p === '/account' ? account() : p === '/login' ? login() : p === '/signup' ? signup() : p === '/bans' ? bansPage() : p === '/reports' ? own('reports')
      : p === '/create' ? own('create', 'maps') : p === '/create/modes' ? own('create', 'modes') : p === '/my/avatar' ? own('avatar')
      : p === '/share' || (p === '/' && q.get('ps')) ? share(q.get('ps')) : p === '/' && q.get('join') ? joinLink(q.get('join')) : home();
    // (the page pops in once; drawn again after a change, it just changes)
    Promise.resolve(go).catch(e => { page().innerHTML = `<div class="panel empty">Something went wrong: ${esc(e && e.message)}</div>`; })
      .then(() => setTimeout(() => page().classList.add('calm'), 700));
  }
  route();
})();
