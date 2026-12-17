/* =====================================================================
   sitereports.js — the website's Reports (/reports), the Owner's and
   admins' (their ask, 2026-12-17: Roblox's Esc menu and its Report tab;
   the game's side is gamemenu.js, the server keeps them: server.js
   reportIn). Open ones first, the newest on top, and Done. A player's
   report: who, who sent it, why, what more they said, the last things the
   reported player said in that server (the server's copy, not the
   sender's), and where. Something wrong with the game: what. Done (Open
   again, on Done), and Ban (the Bans page's own box). site.js routes
   /reports here.
   ===================================================================== */
'use strict';

(window.SitePages = window.SitePages || {}).reports = S => {
  const { call, esc, toast, page, title, ensureWho, needLogin, goLogin, profUrl, busy, modBox } = S;
  const when = ms => new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });      // (in English, as the page)
  let tab = 'open';
  if (!document.getElementById('rp-css')) {
    const style = document.createElement('style');
    style.id = 'rp-css';
    style.textContent = REPORTS_CSS;
    document.head.appendChild(style);
  }
  const person = (x, guest) => (x && x.n ? `<a href="${profUrl(x.n, x.uid)}">${esc(x.dn || x.n)}</a> <span class="rp-un">@${esc(x.n)}</span>`
    : `<b>${esc((x && x.dn) || 'Someone')}</b> <span class="rp-un">${guest || 'Guest'}</span>`);
  const where = w => !w ? '' : `${w.ffa ? 'The FFA server' : w.ps ? 'A private server' : 'Server'} ${esc(String(w.room || ''))}${w.match ? ' · in a match' : ''}`;
  const clock = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  async function draw() {
    title('Reports');
    const me = await ensureWho();
    if (!me) { needLogin('The Reports page is for the Owner and admins.'); return; }
    const r = await call('reports');
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel hero"><h1>Reports</h1><div class="sub">${esc(r.error || 'That didn\'t work.')}</div><a class="btn" href="/home">HOME</a></div>`; return; }
    const list = tab === 'open' ? r.open : r.done, why = r.why || {};
    const row = (x, i) => {
      const said = x.kind === 'p' ? `<div class="rp-said"><div class="rp-st">What they said last in that server</div>`
        + (x.said && x.said.length ? x.said.map(([at, t]) => `<div class="rp-l"><i>${esc(clock(at))}</i><span>${esc(t)}</span></div>`).join('') : '<div class="rp-l none">Nothing in the chat.</div>') + '</div>' : '';
      const head = x.kind === 'p' ? `<div class="rp-who">${person(x.who)}<span class="rp-why">${esc(why[x.why] || x.why || '')}</span></div>`
        : '<div class="rp-who"><b>Something wrong with the game</b><span class="rp-why game">The game</span></div>';
      const acts = (tab === 'open' ? `<button class="btn sm" data-d="${x.id}">DONE</button>` : `<button class="btn sm dark" data-o="${x.id}">OPEN AGAIN</button>`)
        + (x.kind === 'p' && x.who && x.who.n ? `<button class="btn sm red" data-b="${x.id}">BAN</button>` : '');
      return `<div class="li rp" style="--i:${Math.min(i, 12)}"><div class="nm">${head}`
        + (x.text ? `<div class="rp-text">${esc(x.text)}</div>` : '') + said
        + `<span>Sent by ${person(x.by, 'a guest')} · ${esc(when(x.at))}</span>`
        + `<span>${where(x.where)}</span>`
        + (x.done ? `<span class="rp-done">Done by <b>${esc(x.done.byDn || x.done.by)}</b> · ${esc(when(x.done.at))}</span>` : '')
        + `</div><div class="acts">${acts}</div></div>`;
    };
    page().innerHTML = `<div class="panel"><h1>Reports</h1><div class="sub" style="margin:4px 0 14px">What players sent from the game's menu (Esc, Report): a player in their server, or something wrong with the game. Mark one done once it's dealt with.</div>`
      + `<div class="tabs" style="margin-bottom:12px"><a href="#" data-t="open"${tab === 'open' ? ' class="on"' : ''}>To look at<span class="dot">${r.open.length}</span></a>`
      + `<a href="#" data-t="done"${tab === 'done' ? ' class="on"' : ''}>Done</a></div>`
      + `<div class="list bl">${list.length ? list.map(row).join('') : `<div class="empty">${tab === 'open' ? 'No reports to look at.' : 'None done yet.'}</div>`}</div></div>`;
    page().querySelectorAll('[data-t]').forEach(a => { a.onclick = e => { e.preventDefault(); tab = a.dataset.t; draw(); }; });
    const mark = (btn, back) => busy(btn, async () => {
      const x = await call('reportdone', Object.assign({ id: +(btn.dataset.d || btn.dataset.o) }, back ? { back: 1 } : {}));
      if (x.out) { goLogin(); return; }
      if (!x.ok) { toast(x.error || 'That didn\'t work.', true); return; }
      toast(back ? 'It\'s back in To look at' : 'Marked done');
      draw();
    });
    page().querySelectorAll('[data-d]').forEach(btn => { btn.onclick = mark(btn, false); });
    page().querySelectorAll('[data-o]').forEach(btn => { btn.onclick = mark(btn, true); });
    page().querySelectorAll('[data-b]').forEach(btn => {
      btn.onclick = () => { const x = list.find(y => y.id === +btn.dataset.b); if (x && x.who) modBox('ban', { name: x.who.n, dn: x.who.dn || x.who.n }, null, draw); };
    });
  }
  return draw();
};

const REPORTS_CSS = `
  .rp .nm { gap: 4px; }
  .rp-who { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
  .rp-who a, .rp-who b { font-weight: 800; font-size: 16px; }
  .rp .nm .rp-un { font-size: 12px; color: var(--fg2); }
  .rp .nm .rp-why { padding: 2px 8px; border-radius: 6px; background: rgba(255,85,127,.85); color: #fff; font-size: 12px; font-weight: 800; text-shadow: var(--outline); }
  .rp .nm .rp-why.game { background: var(--blue); }
  .rp-text { font-size: 14px; color: var(--fg); white-space: pre-wrap; overflow-wrap: anywhere; padding: 6px 9px; border-radius: 6px; background: var(--well2); }
  .rp-said { display: grid; gap: 2px; padding: 6px 9px; border-radius: 6px; background: var(--well2); }
  .rp-st { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .5px; color: var(--fg2); margin-bottom: 2px; }
  .rp-l { display: flex; gap: 8px; font-size: 13px; }
  .rp-l i { font-style: normal; color: var(--fg2); flex: none; min-width: 58px; }
  .rp .nm .rp-l span { overflow-wrap: anywhere; white-space: normal; overflow: visible; font-size: 13px; color: var(--fg); }
  .rp-l.none { color: var(--fg2); }
  .rp .nm .rp-done { color: var(--ink-green); }
  .rp .nm > span a { font-weight: 800; }
`;
