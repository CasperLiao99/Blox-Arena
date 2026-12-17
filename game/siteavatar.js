/* =====================================================================
   siteavatar.js — the website's Avatar Editor, /my/avatar (their ask,
   2026-12-17: "make the avatar editor the same as roblox", and it's the
   website's, not the game's). Roblox's layout in the website's look: your
   avatar in 3D on the left (drag to turn it, the wheel to come closer, its
   animations to try) and what you're wearing under it; on the right the
   tabs (Recent, Characters, Body, Clothing, Accessories), each one's kinds,
   where you are (Body › Faces), and the items as cards, a tick on what you
   wear. A click wears it (a worn hat or glasses: off again), saved at once
   as Roblox's is: on your account (server.js lookset), on you in the game
   if it's open, and your pictures for the website drawn again. Characters:
   looks you keep by name, to wear again. The faces, hats and glasses are
   avatar.js's; the body and its animations the game's own (assets.js).
   ===================================================================== */
'use strict';

(window.SitePages = window.SitePages || {}).avatar = S => {
  const { call, esc, toast, page, title, ensureWho, needLogin, tok, goLogin, $, $$ } = S;
  const TABS = [
    ['recent', 'Recent', []],
    ['chars', 'Characters', []],
    ['body', 'Body', [['skin', 'Skin Tone'], ['face', 'Faces']]],
    ['clothing', 'Clothing', [['shirt', 'Shirts'], ['pants', 'Pants']]],
    ['acc', 'Accessories', [['hat', 'Hats'], ['glasses', 'Glasses']]]
  ];
  const KIND = { skin: ['body', 'Skin Tone'], face: ['body', 'Face'], shirt: ['clothing', 'Shirt'], pants: ['clothing', 'Pants'], hat: ['acc', 'Hat'], glasses: ['acc', 'Glasses'] };
  const COLS = { skin: AV_SKINS, shirt: AV_SHIRTS, pants: AV_PANTS };
  const LISTS = { face: AV_FACES, hat: AV_HATS, glasses: AV_GLASSES };
  const ANIMS = [['idle', 'Idle'], ['walk', 'Walk'], ['run', 'Run'], ['dance', 'Dance']];
  const RECENT = 'bloxarena.avRecent';
  const ICON = {
    tick: 'M9.5 16.2 4.8 11.5l-1.6 1.6 6.3 6.3L21 7.9l-1.6-1.6z',
    plus: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
    dots: 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
    reset: 'M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
    shirt: 'M8 3 3.5 5.5 1.5 10l3.2 1.6L6 9.6V21h12V9.6l1.3 2 3.2-1.6-2-4.5L16 3c-.7 1.6-2.2 2.7-4 2.7S8.7 4.6 8 3z',
    pants: 'M6 2h12l1.2 20h-5.4L12 10.5 10.2 22H4.8z'
  };
  const svg = (k, c, fill) => `<svg class="${c || 'ai'}" viewBox="0 0 24 24"><path d="${ICON[k]}"${fill ? ` fill="${fill}"` : ''}/></svg>`;
  const style = document.createElement('style');
  style.textContent = AE_CSS;
  document.head.appendChild(style);
  const st = { look: null, outfits: [], tab: 'body', sub: 'skin', saveT: 0, saving: false, again: false, dirty: false, picT: 0, me: null };

  // ---------------------------------------------------------------- pictures (one renderer for them all, off the page)
  const SH = { R: null, scene: null, cache: {}, q: [], busy: false };
  function shotInit() {
    SH.R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    SH.R.setPixelRatio(1);
    SH.R.outputEncoding = THREE.sRGBEncoding;
    SH.R.toneMapping = THREE.ACESFilmicToneMapping; SH.R.toneMappingExposure = 0.68;     // (the game's: world.js)
    SH.R.setClearColor(0x000000, 0);
    // (the game's pictures' light: ui.js headshot)
    SH.scene = new THREE.Scene();
    SH.scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.0));
    const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(-1.5, 2, -3); SH.scene.add(d);
  }
  function snap(rig, cam, w, h) {
    SH.R.setSize(w, h, false);
    SH.scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    SH.R.render(SH.scene, cam);
    const url = SH.R.domElement.toDataURL('image/png');
    SH.scene.remove(rig.root);
    if (rig.skin) rig.skin.geometry.dispose();       // (its own colours: the rest is shared)
    return url;
  }
  const headPos = rig => { rig.root.updateMatrixWorld(true); return rig.joints.Head.getWorldPosition(new THREE.Vector3()); };
  /** head and shoulders, 128 x 128: as the game's (ui.js headshot) */
  function headShot(look) {
    const rig = Assets.makeRig('r15', look), h = headPos(rig), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    cam.position.set(h.x + 0.55, h.y + 0.42, h.z - 1.9);
    cam.lookAt(h.x, h.y + 0.16, h.z);
    return snap(rig, cam, 128, 128);
  }
  /** standing, 200 x 300: as the game's (social.js bodyShot) */
  function bodyShot(look) {
    const rig = Assets.makeRig('r15', look), an = new Animator(rig);
    an.play('base', 'idle', { fade: 0 }); an.update(0.4); an.apply();
    rig.root.rotation.y = Math.PI + 0.35;
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root), mid = box.getCenter(new THREE.Vector3()), h = box.max.y - box.min.y;
    const cam = new THREE.PerspectiveCamera(30, 2 / 3, 0.05, 50);
    cam.position.set(mid.x, mid.y + h * 0.04, mid.z + h * 2.05);
    cam.lookAt(mid.x, mid.y, mid.z);
    return snap(rig, cam, 200, 300);
  }
  /** a hat or glasses, on a plain head */
  function itemShot(kind, id) {
    const rig = Assets.makeRig('r15', { skin: '#d9dde3', shirt: '#aab2bd', pants: '#6b7480', face: 'smile', [kind]: id }), h = headPos(rig);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20), tall = kind === 'hat' ? 0.42 : 0.36, far = kind === 'hat' ? 2.65 : 1.7;
    cam.position.set(h.x + far * 0.36, h.y + tall + far * 0.18, h.z - far);
    cam.lookAt(h.x, h.y + tall, h.z);
    return snap(rig, cam, 160, 160);
  }
  /** a face, drawn on a head of your skin's colour */
  function faceShot(id, skin) {
    const c = document.createElement('canvas'), f = document.createElement('canvas');
    c.width = c.height = 128; f.width = 256; f.height = 128;
    Avatar.drawFace(f.getContext('2d'), id);
    const g = c.getContext('2d');
    g.fillStyle = skin;
    g.beginPath(); g.roundRect ? g.roundRect(14, 14, 100, 100, 30) : g.rect(14, 14, 100, 100); g.fill();
    g.drawImage(f, 64, 0, 128, 128, 14, 14, 100, 100);
    return c.toDataURL('image/png');
  }
  /** an item's picture, now (from the cache) or soon (drawn a few at a time: <img data-th>) */
  function thumb(key, make) {
    if (SH.cache[key]) return `<img alt="" src="${SH.cache[key]}">`;
    SH.q.push([key, make]);
    pump();
    return `<img alt="" data-th="${esc(key)}">`;
  }
  function pump() {
    if (SH.busy || !SH.q.length) return;
    SH.busy = true;
    requestAnimationFrame(() => {
      const t0 = performance.now();
      while (SH.q.length && performance.now() - t0 < 24) {
        const [key, make] = SH.q.shift();
        if (!SH.cache[key]) try { SH.cache[key] = make(); } catch (e) { SH.cache[key] = ''; }
        $$(`img[data-th="${CSS.escape(key)}"]`).forEach(img => { img.src = SH.cache[key]; img.removeAttribute('data-th'); });
      }
      SH.busy = false;
      pump();
    });
  }

  // ---------------------------------------------------------------- the 3D view
  const V = { R: null, scene: null, cam: null, rig: null, an: null, yaw: 0.35, dist: 6.6, drag: null, last: 0, anim: 'idle', on: true };
  function viewInit(canvas) {
    V.R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    V.R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    V.R.outputEncoding = THREE.sRGBEncoding;
    V.R.toneMapping = THREE.ACESFilmicToneMapping; V.R.toneMappingExposure = 0.8;       // (the game's look, a little brighter: world.js has 0.68 under its sun)
    V.R.setClearColor(0x000000, 0);
    V.scene = new THREE.Scene();
    V.scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 0.95));
    const key = new THREE.DirectionalLight(0xffffff, 0.85); key.position.set(-2, 3.5, 4); V.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc7ff, 0.45); rim.position.set(2.5, 2.5, -3); V.scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.005;
    V.scene.add(disc);
    V.cam = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
    V.rig = Assets.makeRig('r15', st.look);
    V.scene.add(V.rig.root);
    V.an = new Animator(V.rig);
    V.an.play('base', 'idle', { fade: 0, loop: true });
    // turn it: drag; closer: the wheel; a double click: as it was
    canvas.addEventListener('pointerdown', e => { V.drag = { x: e.clientX, yaw: V.yaw }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); });
    canvas.addEventListener('pointermove', e => { if (V.drag) V.yaw = V.drag.yaw + (e.clientX - V.drag.x) * 0.011; });
    const up = () => { V.drag = null; canvas.classList.remove('grab'); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); V.dist = Math.max(3.4, Math.min(9, V.dist + e.deltaY * 0.004)); }, { passive: false });
    canvas.addEventListener('dblclick', () => { V.yaw = 0.35; V.dist = 6.6; });
    V.last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    if (!V.on) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - V.last) / 1000);
    V.last = now;
    const c = V.R.domElement, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * V.R.getPixelRatio()) || c.height !== Math.round(h * V.R.getPixelRatio())) { V.R.setSize(w, h, false); V.cam.aspect = w / h; V.cam.updateProjectionMatrix(); }
    V.an.update(dt); V.an.apply();
    V.rig.root.rotation.y = Math.PI + V.yaw;
    V.cam.position.set(0, 1.62 + V.dist * 0.05, V.dist);
    V.cam.lookAt(0, 1.47, 0);
    V.R.render(V.scene, V.cam);
  }
  function anim(k) {
    V.anim = k;
    V.an.play('base', k, { fade: 0.2, loop: true });
    $$('.ae-an', page()).forEach(b => b.classList.toggle('on', b.dataset.an === k));
  }

  // ---------------------------------------------------------------- wearing, saving
  function recent() { try { const l = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function remember(k, v) {
    const l = recent().filter(x => !(x.k === k && x.v === v));
    l.unshift({ k, v });
    try { localStorage.setItem(RECENT, JSON.stringify(l.slice(0, 30))); } catch (e) { /* ignore */ }
  }
  /** wear it (k: skin, shirt, pants, face, hat, glasses); a worn hat or glasses: off */
  function wear(k, v, noRecent) {
    if ((k === 'hat' || k === 'glasses') && st.look[k] === v) v = '';
    const look = Avatar.clean(Object.assign({}, st.look, { [k]: v }));
    if (Avatar.same(look, st.look)) return;
    st.look = look;
    if (v && !noRecent) remember(k, v);
    changed();
  }
  function changed() {
    Assets.colorRig(V.rig, st.look);
    st.dirty = true;
    drawItems(); drawWearing();
    status('saving');
    clearTimeout(st.saveT);
    st.saveT = setTimeout(save, 650);
  }
  async function save() {
    clearTimeout(st.saveT); st.saveT = 0;
    if (st.saving) { st.again = true; return; }
    st.saving = true;
    const look = st.look, r = await call('lookset', { look });
    st.saving = false;
    if (r.out) { goLogin(); return; }
    if (!r.ok) { status('err', r.error); return; }
    if (st.again || st.saveT) { st.again = false; if (!st.saveT) save(); return; }
    st.dirty = false;
    status('saved');
    pics();
  }
  /** your pictures for the website (your profile, lists, the top bar): drawn here now, as the game did */
  function pics() {
    clearTimeout(st.picT);
    st.picT = setTimeout(async () => {
      const look = st.look, r = await call('pic', { head: headShot(look), body: bodyShot(look) });
      if (!r.ok) return;
      try { localStorage.setItem('bloxarena.pic.' + st.me.name.toLowerCase(), Avatar.key(look)); } catch (e) { /* ignore */ }    // (the game's: it needn't draw them again)
      const img = $('#nav .nav-r .me img.av');
      if (img) img.src = `/pic/${encodeURIComponent(st.me.name.toLowerCase())}/head.png?v=${r.at}`;
    }, 1200);
  }
  function status(k, err) {
    const el = $('.ae-st', page());
    if (!el) return;
    el.className = 'ae-st ' + k;
    el.textContent = k === 'saving' ? 'Saving…' : k === 'saved' ? 'Saved' : 'Not saved: ' + (err || 'try again');
  }
  // (leaving with a change on its way: it goes anyway)
  addEventListener('pagehide', () => {
    if (!st.dirty || !st.look) return;
    try { navigator.sendBeacon('/api/lookset', new Blob([JSON.stringify({ token: tok.get(), look: st.look })], { type: 'application/json' })); } catch (e) { /* ignore */ }
  });

  // ---------------------------------------------------------------- the page
  function shell() {
    page().classList.add('wide');
    page().innerHTML = `<div class="ae"><div class="ae-top"><div class="grow"><h1>Avatar Editor</h1><div class="sub">What you wear in the game. A click wears it, and it's saved: on you in the game at once, if it's open.</div></div>`
      + `<span class="ae-st saved">Saved</span></div><div class="ae-grid">`
      + `<section class="panel ae-view"><div class="ae-stage"><canvas></canvas>`
      + `<button class="ae-tool" data-act="reset" title="As it was (double click)">${svg('reset')}</button>`
      + `<div class="ae-anims">${ANIMS.map(([k, n]) => `<button class="ae-an${k === 'idle' ? ' on' : ''}" data-an="${k}">${n}</button>`).join('')}</div>`
      + `<div class="ae-hint">Drag to turn · Wheel to zoom</div></div>`
      + `<div class="ae-wear"><b>Currently Wearing</b><div class="ae-wl"></div></div></section>`
      + `<section class="panel ae-shop"><nav class="ae-tabs">${TABS.map(([k, n]) => `<button class="ae-tab" data-tab="${k}">${n}</button>`).join('')}</nav>`
      + `<div class="ae-subs"></div><div class="ae-crumb"></div><div class="ae-items"></div></section></div></div>`;
  }
  const card = (k, v, name, th, on, cls, extra) => `<button class="ae-it${on ? ' on' : ''}${cls ? ' ' + cls : ''}" data-k="${k}" data-v="${esc(v)}" title="${esc(name)}">`
    + `<div class="ae-th">${th}</div>${cls === 'col' ? '' : `<span class="ae-nm">${esc(name)}</span>`}<i class="ae-ck">${svg('tick', '')}</i>${extra || ''}</button>`;
  const colTh = (k, c) => (k === 'skin' ? `<i class="ae-head" style="--c:${c}"></i>` : `<span class="ae-cloth">${svg(k === 'shirt' ? 'shirt' : 'pants', 'ae-ci', c)}</span>`);
  function itemCard(k, v) {
    if (COLS[k]) return card(k, v, KIND[k][1] + ' ' + v, colTh(k, v), st.look[k] === v, 'col');
    const it = (k === 'face' ? AV_FACE_BY : k === 'hat' ? AV_HAT_BY : AV_GLASSES_BY)[v];
    if (!it) return '';
    const th = k === 'face' ? thumb('face:' + v + ':' + st.look.skin, () => faceShot(v, st.look.skin)) : thumb(k + ':' + v, () => itemShot(k, v));
    return card(k, v, it[1], th, st.look[k] === v);
  }
  function drawTabs() {
    $$('.ae-tab', page()).forEach(b => b.classList.toggle('on', b.dataset.tab === st.tab));
    const t = TABS.find(x => x[0] === st.tab), subs = t[2];
    $('.ae-subs', page()).innerHTML = subs.map(([k, n]) => `<button class="ae-sub${k === st.sub ? ' on' : ''}" data-sub="${k}">${n}</button>`).join('');
    $('.ae-subs', page()).hidden = !subs.length;
    const sub = subs.find(x => x[0] === st.sub);
    $('.ae-crumb', page()).innerHTML = esc(t[1]) + (sub ? ` <span>›</span> <b>${esc(sub[1])}</b>` : '');
  }
  function drawItems() {
    const box = $('.ae-items', page());
    if (!box) return;
    const sc = box.scrollTop;
    let html = '';
    if (st.tab === 'recent') {
      const l = recent().filter(x => KIND[x.k] && (COLS[x.k] ? AV_HEX.test(x.v) : (x.k === 'face' ? AV_FACE_BY : x.k === 'hat' ? AV_HAT_BY : AV_GLASSES_BY)[x.v]));
      html = l.length ? l.map(x => itemCard(x.k, x.v)).join('') : '<div class="ae-none">Nothing yet: what you wear shows here.</div>';
    } else if (st.tab === 'chars') {
      html = `<button class="ae-it ae-new" data-act="newchar"><div class="ae-th">${svg('plus', 'ae-plus')}</div><span class="ae-nm">Create</span></button>`
        + st.outfits.map(o => card('char', o.id, o.name, thumb('body:' + Avatar.key(o.look), () => bodyShot(o.look)), Avatar.same(o.look, st.look), 'char',
          `<span class="ae-dots" data-act="charmenu" data-id="${esc(o.id)}" title="More">${svg('dots', '')}</span>`)).join('');
    } else if (COLS[st.sub]) {
      const k = st.sub, cur = st.look[k], mine = COLS[k].includes(cur);
      html = COLS[k].map(c => itemCard(k, c)).join('')
        + `<label class="ae-it col ae-cus${mine ? '' : ' on'}" title="Any colour"><input type="color" data-cus="${k}" value="${esc(cur)}"><div class="ae-th">`
        + `${mine ? '<i class="ae-wheel"></i>' : colTh(k, cur)}</div><span class="ae-nm">Custom</span><i class="ae-ck">${svg('tick', '')}</i></label>`;
    } else html = LISTS[st.sub].map(f => itemCard(st.sub, f[0])).join('');
    box.innerHTML = html;
    box.scrollTop = sc;
  }
  function drawWearing() {
    const l = $('.ae-wl', page()), L = st.look, nm = Avatar.names(L);
    const w = (k, v, label, th, off) => `<button class="ae-w" data-goto="${k}" title="${esc(label)}">${th}${off ? `<span class="ae-off" data-off="${k}" title="Take it off">${svg('x', '')}</span>` : ''}</button>`;
    l.innerHTML = w('skin', L.skin, 'Skin Tone', colTh('skin', L.skin)) + w('shirt', L.shirt, 'Shirt', colTh('shirt', L.shirt)) + w('pants', L.pants, 'Pants', colTh('pants', L.pants))
      + w('face', L.face, 'Face: ' + nm.face, thumb('face:' + L.face + ':' + L.skin, () => faceShot(L.face, L.skin)))
      + (L.hat ? w('hat', L.hat, 'Hat: ' + nm.hat, thumb('hat:' + L.hat, () => itemShot('hat', L.hat)), true) : '')
      + (L.glasses ? w('glasses', L.glasses, 'Glasses: ' + nm.glasses, thumb('glasses:' + L.glasses, () => itemShot('glasses', L.glasses)), true) : '');
  }
  function go(tab, sub) {
    st.tab = tab;
    const t = TABS.find(x => x[0] === tab);
    st.sub = sub && t[2].some(x => x[0] === sub) ? sub : t[2].length ? t[2][0][0] : '';
    drawTabs(); drawItems();
    $('.ae-items', page()).scrollTop = 0;
  }

  // ---------------------------------------------------------------- Characters
  function modal(html) {
    const box = document.createElement('div');
    box.className = 'mod';
    box.innerHTML = `<div class="panel mbox"><button class="mx" title="Close" aria-label="Close">${svg('x', '')}</button>${html}</div>`;
    const close = () => { box.remove(); document.removeEventListener('keydown', k); };
    const k = e => { if (e.key === 'Escape') close(); };
    box.addEventListener('pointerdown', e => { if (e.target === box) close(); });
    $('.mx', box).onclick = close;
    document.addEventListener('keydown', k);
    document.body.appendChild(box);
    box.close = close;
    return box;
  }
  function nameBox(head, text, value, ok, fn) {
    const box = modal(`<h2>${esc(head)}</h2><div class="sub">${esc(text)}</div><label class="f" style="margin-top:6px">Name<input type="text" maxlength="24" value="${esc(value)}"></label>`
      + `<div class="err"></div><div class="macts"><button class="btn dark" data-x>Cancel</button><button class="btn" data-go>${esc(ok)}</button></div>`);
    const inp = $('input', box), err = $('.err', box), btn = $('[data-go]', box);
    const done = async () => {
      const n = inp.value.trim().replace(/\s+/g, ' ');
      if (!n) { err.textContent = 'Name it first.'; inp.focus(); return; }
      btn.disabled = true;
      const r = await fn(n);
      btn.disabled = false;
      if (r && !r.ok) { err.textContent = r.error || 'That didn\'t work.'; return; }
      box.close();
    };
    $('[data-x]', box).onclick = () => box.close();
    btn.onclick = done;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }
  async function outfitSave(body, okText) {
    const r = await call('outfitsave', body);
    if (r.out) { goLogin(); return r; }
    if (r.ok) { st.outfits = r.outfits; drawItems(); toast(okText); }
    return r;
  }
  function charMenu(btn, id) {
    closeMenu();
    const o = st.outfits.find(x => x.id === id);
    if (!o) return;
    const m = document.createElement('div');
    m.className = 'ae-menu';
    m.innerHTML = `<button data-cm="wear">Wear</button><button data-cm="update">Update to what I'm wearing</button><button data-cm="rename">Rename</button><button class="no" data-cm="del">Delete</button>`;
    document.body.appendChild(m);
    const rc = btn.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, rc.right - m.offsetWidth)) + 'px';
    m.style.top = (rc.bottom + 6 + m.offsetHeight > innerHeight ? rc.top - m.offsetHeight - 6 : rc.bottom + 6) + 'px';
    m.onclick = async e => {
      const b = e.target.closest('[data-cm]');
      if (!b) return;
      closeMenu();
      if (b.dataset.cm === 'wear') wearChar(o);
      else if (b.dataset.cm === 'update') await outfitSave({ id: o.id, name: o.name, look: st.look }, `"${o.name}" is what you're wearing now.`);
      else if (b.dataset.cm === 'rename') nameBox('Rename', 'A new name for this Character.', o.name, 'Rename', n => outfitSave({ id: o.id, name: n, look: o.look }, 'Renamed.'));
      else {
        const r = await call('outfitdel', { id: o.id });
        if (r.ok) { st.outfits = r.outfits; drawItems(); toast(`"${o.name}" deleted.`); } else if (r.out) goLogin();
      }
    };
  }
  function closeMenu() { const m = $('.ae-menu'); if (m) m.remove(); }
  function wearChar(o) {
    if (Avatar.same(o.look, st.look)) return;
    st.look = Avatar.clean(o.look);
    changed();
  }

  // ---------------------------------------------------------------- clicks
  function wire() {
    const root = page();
    root.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('input[type=color]')) return;
      const off = t.closest('[data-off]');
      if (off) { e.preventDefault(); wear(off.dataset.off, st.look[off.dataset.off]); return; }
      const dots = t.closest('[data-act="charmenu"]');
      if (dots) { e.stopPropagation(); charMenu(dots, dots.dataset.id); return; }
      const a = t.closest('[data-act]');
      if (a) {
        if (a.dataset.act === 'reset') { V.yaw = 0.35; V.dist = 6.6; }
        else if (a.dataset.act === 'newchar') nameBox('Create a Character', 'What you\'re wearing now, kept by a name: a click wears it again.', 'Character ' + (st.outfits.length + 1), 'Create',
          n => outfitSave({ name: n, look: st.look }, `"${n}" saved.`));
        return;
      }
      const tab = t.closest('[data-tab]'); if (tab) { go(tab.dataset.tab); return; }
      const sub = t.closest('[data-sub]'); if (sub) { go(st.tab, sub.dataset.sub); return; }
      const an = t.closest('[data-an]'); if (an) { anim(an.dataset.an); return; }
      const gt = t.closest('[data-goto]'); if (gt) { go(KIND[gt.dataset.goto][0], gt.dataset.goto); return; }
      const it = t.closest('.ae-it[data-k]');
      if (it) {
        if (it.dataset.k === 'char') { const o = st.outfits.find(x => x.id === it.dataset.v); if (o) wearChar(o); return; }
        wear(it.dataset.k, it.dataset.v);
      }
    });
    // (a custom colour: on you as you pick it, kept when you're done)
    root.addEventListener('input', e => {
      const k = e.target.dataset && e.target.dataset.cus;
      if (!k || !AV_HEX.test(e.target.value)) return;
      st.look = Avatar.clean(Object.assign({}, st.look, { [k]: e.target.value }));
      Assets.colorRig(V.rig, st.look);
    });
    root.addEventListener('change', e => {
      const k = e.target.dataset && e.target.dataset.cus;
      if (!k || !AV_HEX.test(e.target.value)) return;
      st.look = Avatar.clean(Object.assign({}, st.look, { [k]: e.target.value }));
      remember(k, e.target.value);
      changed();
    });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.ae-menu') && !e.target.closest('[data-act="charmenu"]')) closeMenu(); });
  }

  return (async () => {
    title('Avatar Editor');
    const me = await ensureWho();
    if (!me) { needLogin('Log in to change your avatar.'); return; }
    st.me = me;
    if (!window.THREE || !window.BLOX_ASSETS || typeof Assets === 'undefined' || typeof Avatar === 'undefined') {
      page().innerHTML = '<div class="panel empty">The Avatar Editor didn\'t load (the 3D part of the page): check your connection and reload.</div>';
      return;
    }
    const [r] = await Promise.all([call('look'), Assets.ready ? null : Assets.init(true)]);
    if (r.out) { goLogin(); return; }
    if (!r.ok) { page().innerHTML = `<div class="panel empty">${esc(r.error || 'That didn\'t work.')}</div>`; return; }
    st.look = Avatar.clean(r.look);
    st.outfits = Array.isArray(r.outfits) ? r.outfits : [];
    shell();
    try { shotInit(); viewInit($('.ae-stage canvas', page())); } catch (e) {
      page().innerHTML = '<div class="panel empty">Your browser can\'t draw 3D here (WebGL is off), so the Avatar Editor can\'t show your avatar.</div>';
      return;
    }
    wire();
    go('body', 'skin');
    drawWearing();
    window.__ae = { st, V, wear, go };          // (tests)
  })();
};

const AE_CSS = `
  main.wide { max-width: 1240px; }
  .ae { display: grid; gap: 16px; }
  .ae-top { display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
  .ae-st { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 999px; background: var(--well2); font-weight: 800; font-size: 13px; text-shadow: var(--ts); }
  .ae-st::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--fg3); }
  .ae-st.saved::before { background: rgb(85,255,127); box-shadow: 0 0 6px rgb(85,255,127); }
  .ae-st.saving::before { background: rgb(255,200,60); animation: aeBlink .8s ease-in-out infinite; }
  .ae-st.err { color: var(--ink-red); } .ae-st.err::before { background: rgb(255,85,127); }
  @keyframes aeBlink { 50% { opacity: .3; } }
  .ae-grid { display: grid; grid-template-columns: 400px 1fr; gap: 16px; align-items: start; }
  .ae-view { position: sticky; top: 76px; padding: 0; overflow: hidden; }
  .ae-stage { position: relative; height: 470px; background: radial-gradient(ellipse at 50% 28%, var(--bg-a), var(--bg-d) 85%); }
  .ae-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; touch-action: none; }
  .ae-stage canvas.grab { cursor: grabbing; }
  .ae-tool { position: absolute; top: 10px; right: 10px; width: 36px; height: 36px; display: grid; place-items: center; padding: 0; border-radius: 6px; border: 2px solid var(--line);
    background: rgba(0,0,0,.45); color: #fff; cursor: pointer; transition: background .15s var(--sine), scale .1s var(--sine); }
  .ae-tool:hover { background: rgba(0,0,0,.65); } .ae-tool:active { scale: .92; }
  .ai { width: 20px; height: 20px; fill: currentColor; }
  .ae-anims { position: absolute; left: 10px; bottom: 10px; display: flex; gap: 4px; padding: 3px; border-radius: 8px; background: rgba(0,0,0,.45); }
  .ae-an { padding: 6px 11px; border: 0; border-radius: 6px; background: transparent; color: #fff; font: 800 12px Montserrat, sans-serif; cursor: pointer; text-shadow: var(--outline);
    transition: background .15s var(--sine); }
  .ae-an:hover { background: rgba(255,255,255,.14); } .ae-an.on { background: var(--green); }
  .ae-hint { position: absolute; left: 12px; top: 12px; font-size: 11px; font-weight: 700; color: var(--fg3); pointer-events: none; }
  .ae-wear { padding: 12px 14px 14px; border-top: 2px solid var(--rule); }
  .ae-wear b { display: block; margin-bottom: 8px; text-shadow: var(--ts); }
  .ae-wl { display: flex; flex-wrap: wrap; gap: 8px; }
  .ae-w { position: relative; width: 52px; height: 52px; padding: 4px; border-radius: 8px; border: 2px solid var(--line); background: var(--well); cursor: pointer; display: grid; place-items: center;
    transition: background .15s var(--sine), scale .1s var(--sine); }
  .ae-w:hover { background: var(--sel); } .ae-w:active { scale: .94; }
  .ae-w img { width: 100%; height: 100%; object-fit: contain; }
  .ae-off { position: absolute; top: -7px; right: -7px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: rgb(232,46,62); border: 2px solid var(--line); }
  .ae-off svg { width: 12px; height: 12px; fill: #fff; }
  .ae-shop { padding: 0; min-width: 0; }
  .ae-tabs { display: flex; gap: 2px; padding: 6px 10px 0; border-bottom: 2px solid var(--rule); overflow-x: auto; scrollbar-width: none; }
  .ae-tab { padding: 12px 14px; border: 0; background: transparent; color: var(--fg); font: 800 14px Montserrat, sans-serif; cursor: pointer; text-shadow: var(--ts); white-space: nowrap;
    border-radius: 6px 6px 0 0; transition: background .15s var(--sine), box-shadow .15s var(--sine); }
  .ae-tab:hover { background: var(--hover); } .ae-tab.on { box-shadow: inset 0 -3px 0 rgb(85,255,127); }
  .ae-subs { display: flex; gap: 6px; padding: 12px 14px 0; flex-wrap: wrap; }
  .ae-sub { padding: 7px 14px; border-radius: 999px; border: 2px solid var(--line); background: var(--well2); color: var(--fg); font: 800 13px Montserrat, sans-serif; cursor: pointer;
    text-shadow: var(--ts); transition: background .15s var(--sine); }
  .ae-sub:hover { background: var(--sel); } .ae-sub.on { background: var(--green); color: #fff; text-shadow: var(--outline); }
  .ae-crumb { padding: 12px 16px 0; font-size: 13px; font-weight: 700; color: var(--fg2); text-shadow: var(--ts); }
  .ae-crumb span { margin: 0 4px; color: var(--fg3); } .ae-crumb b { color: var(--fg); }
  .ae-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; padding: 12px 14px 16px; max-height: calc(100vh - 250px); min-height: 300px;
    overflow-y: auto; align-content: start; }
  .ae-it { position: relative; display: grid; gap: 6px; align-content: start; padding: 7px; border-radius: 8px; border: 2px solid transparent; background: var(--well); color: var(--fg);
    cursor: pointer; text-align: center; font: inherit; animation: pop .25s var(--back) backwards; transition: background .15s var(--sine), border-color .15s var(--sine), scale .1s var(--sine); }
  main.calm .ae-it { animation: none; }
  .ae-it:hover { background: var(--sel); } .ae-it:active { scale: .96; }
  .ae-it.on { border-color: rgb(85,255,127); }
  .ae-th { position: relative; aspect-ratio: 1; border-radius: 6px; display: grid; place-items: center; overflow: hidden; background: radial-gradient(circle at 50% 35%, rgba(255,255,255,.16), rgba(0,0,0,.22)); }
  .ae-th img { width: 100%; height: 100%; object-fit: contain; }
  .ae-th img[data-th] { visibility: hidden; }
  .ae-nm { font-size: 12px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: var(--ts); }
  .ae-ck { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: rgb(85,255,127);
    box-shadow: 0 1px 4px rgba(0,0,0,.4); scale: 0; transition: scale .2s var(--back); }
  .ae-ck svg { width: 15px; height: 15px; fill: #0b2a14; }
  .ae-it.on .ae-ck { scale: 1; }
  .ae-head { width: 62%; height: 62%; border-radius: 30%; background: var(--c); box-shadow: inset 0 -6px 0 rgba(0,0,0,.12), 0 2px 6px rgba(0,0,0,.3); }
  .ae-cloth { display: grid; place-items: center; width: 70%; height: 70%; }
  .ae-ci { width: 100%; height: 100%; filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
  .ae-ci path { stroke: rgba(0,0,0,.28); stroke-width: .6; }
  .ae-cus input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
  .ae-wheel { width: 62%; height: 62%; border-radius: 50%; background: conic-gradient(#ff4d4d, #ffd24d, #4dff88, #4dd8ff, #6b6bff, #ff4dd8, #ff4d4d); box-shadow: 0 2px 6px rgba(0,0,0,.3); }
  .ae-new .ae-th { border: 2px dashed var(--line); background: transparent; }
  .ae-plus { width: 40%; height: 40%; fill: var(--fg2); }
  .ae-dots { position: absolute; right: 4px; bottom: 4px; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 6px; }
  .ae-dots:hover { background: var(--hover); } .ae-dots svg { width: 18px; height: 18px; fill: var(--fg); }
  .ae-it.char .ae-nm { padding-right: 22px; }
  .ae-none { grid-column: 1 / -1; padding: 30px; text-align: center; color: var(--fg3); font-weight: 700; }
  .ae-menu { position: fixed; z-index: 35; min-width: 220px; display: grid; gap: 2px; padding: 6px; border-radius: 8px; border: 2px solid var(--line); background: var(--nav);
    box-shadow: var(--glow); backdrop-filter: blur(12px); animation: drop .18s var(--back); }
  .ae-menu button { padding: 9px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--fg); font: 700 13px Montserrat, sans-serif; text-align: left; cursor: pointer; text-shadow: var(--ts); }
  .ae-menu button:hover { background: var(--sel); } .ae-menu button.no { color: var(--ink-red); }
  @media (max-width: 900px) { .ae-grid { grid-template-columns: 1fr; } .ae-view { position: static; } .ae-stage { height: 360px; } .ae-items { max-height: none; } }
`;
