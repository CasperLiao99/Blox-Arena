/* =====================================================================
   tasks.js — cubes, the currency (a cyan cube with rounded edges: the
   keys in their video of Rivals, 2026-12-08), and the daily tasks that
   earn them: the count on top of the lobby (its + opens the tasks), the
   tasks panel under the chat, a "Task Completed" toast for each one done.
   Saved with the rest of your save (Settings.data.cubes / .tasks).
   ===================================================================== */
'use strict';

// ---- settings: the daily tasks (new ones at midnight, your clock), what each needs and pays ----
const DAILY_TASKS = [
  { id: 'play', name: 'Play matches', goal: 3, reward: 1 },
  { id: 'elims', name: 'Eliminations', goal: 15, reward: 2 },
  { id: 'wins', name: 'Win matches', goal: 2, reward: 3 }
];
const DAILY_BONUS = 5;           // cubes for doing all of them

/** the cube: three faces with their corners rounded (each face stroked in its own colour, round
    joins), a light rim along the top edges */
/* the cube, the currency: a real 3D one (their ask, 2026-12-08), a glossy cyan rounded cube shown
   corner-on, drawn once at load into a picture */
function cubePicture() {
  let r = null;
  try {
    const S = 128, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a5a78, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1.2, 3, 2); scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fe8ff, 0.55); fill.position.set(2.5, -0.5, 1.5); scene.add(fill);
    // a rounded cube: a finely cut box, each point pulled in onto a smaller box plus a radius
    const size = 1, rad = 0.17, h = size / 2 - rad, geo = new THREE.BoxGeometry(size, size, size, 24, 24, 24), P = geo.attributes.position, Nm = geo.attributes.normal;
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      c.set(clamp(v.x, -h, h), clamp(v.y, -h, h), clamp(v.z, -h, h));
      v.sub(c).normalize();
      Nm.setXYZ(i, v.x, v.y, v.z);
      P.setXYZ(i, c.x + v.x * rad, c.y + v.y * rad, c.z + v.z * rad);
    }
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x3ad6f4, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0x0b5f78, emissiveIntensity: 0.45 });
    const cube = new THREE.Mesh(geo, mat);
    cube.rotation.set(Math.atan(1 / Math.SQRT2), Math.PI / 4, 0);       // (a corner toward you: three faces)
    scene.add(cube);
    const cam = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 10);
    cam.position.set(0, 0, 4);
    r.render(scene, cam);
    const url = cv.toDataURL('image/png');
    geo.dispose(); mat.dispose();
    return url;
  } catch (e) { return ''; }
  finally { if (r) { r.dispose(); if (r.forceContextLoss) r.forceContextLoss(); } }
}
const CUBE_ICON = `<img class="cube" src="${cubePicture()}" alt="" draggable="false">`;
const CHECK_PATH = 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z';
const TASK_ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  elims: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
  wins: '<svg viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3zM6 7v1a2 2 0 0 0 1.4 1.9A7 7 0 0 1 7 8V7zm12 0h-1v1a7 7 0 0 1-.4 1.9A2 2 0 0 0 18 8z"/></svg>',
  bonus: '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/></svg>'
};

const Tasks = {
  shown: 0, rows: {},

  init() {
    const d = Settings.data;
    $('cubes').innerHTML = CUBE_ICON + '<span id="cube-n">0</span><button id="cube-plus" title="Daily tasks">+</button>';
    // (every task done: the panel's gone for today, so the + shows the Tasks screen instead)
    // the + by your cubes: the Shop's Cubes (their ask); the Shop is the lobby's
    $('cube-plus').onclick = () => {
      Sfx.play('click', 0.6);
      if (G.state !== 'lobby') { Chat.system('The Shop opens in the lobby.'); return; }
      if (G.uiOpen === 'armory') Armory.close(true);
      if (!G.uiOpen || G.uiOpen === 'screen') Menus.open('shop', 'cubes');
    };
    $('cube-plus').onmouseenter = () => Sfx.play('hover', 0.4);
    const list = DAILY_TASKS.concat([{ id: 'bonus', name: 'Complete all tasks', goal: DAILY_TASKS.length, reward: DAILY_BONUS }]);
    $('tasks').innerHTML = `<div class="th"><svg viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg>Daily Tasks<span class="clock"></span>`
      + '<svg class="chev" viewBox="0 0 24 24"><path d="M7 9l5 5 5-5z"/></svg></div><div class="tl">'
      + list.map(t => `<div class="tk${t.id === 'bonus' ? ' bonus' : ''}" data-id="${t.id}"><span class="ic">${TASK_ICONS[t.id]}</span><span class="nm">${t.name}</span>`
        + `<span class="rw"></span><span class="bar2"><i></i></span><span class="pg"></span></div>`).join('') + '</div>';
    for (const el of $('tasks').querySelectorAll('.tk')) this.rows[el.dataset.id] = { el, rw: el.querySelector('.rw'), bar: el.querySelector('.bar2 i'), pg: el.querySelector('.pg'), key: null };
    $('tasks').querySelector('.th').onclick = () => { this.open(!!Settings.data.tasksShut); Sfx.play('click', 0.5); };
    $('tasks').classList.toggle('shut', !!d.tasksShut);
    // your eliminations in a match count (online too)
    Combat.onKill.push((v, k) => { if (k && k.isPlayer && v !== k && G.state === 'match' && !Net.ps) this.add('elims', 1); });   // (not in a private server)
    this.refresh();
  },
  /** someone logged in or out: their save's cubes and tasks */
  refresh() {
    if (!(Settings.data.cubes >= 0)) Settings.data.cubes = 0;
    this.setCount(Settings.data.cubes);
    $('tasks').classList.toggle('shut', !!Settings.data.tasksShut);
    this.render();
  },
  /** open (or with false, fold) the tasks panel */
  open(on) {
    const el = $('tasks'), shut = on === false;
    Settings.data.tasksShut = shut; Settings.save();
    el.classList.toggle('shut', shut);
    if (!shut) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  },
  today() { const t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); },
  /** today's progress (a new day: fresh tasks) */
  state() {
    const d = Settings.data, day = this.today();
    if (!d.tasks || typeof d.tasks !== 'object' || d.tasks.day !== day) d.tasks = { day, p: {}, got: {}, bonus: false };
    return d.tasks;
  },
  /** progress on a task; it pays once, when it's done (and all of them: the bonus) */
  add(id, n) {
    const s = this.state(), t = DAILY_TASKS.find(x => x.id === id);
    if (!t || s.got[id]) return;
    s.p[id] = Math.min(t.goal, (s.p[id] || 0) + n);
    if (s.p[id] >= t.goal) { s.got[id] = true; this.give(t.reward, 'Task Completed'); }
    if (!s.bonus && DAILY_TASKS.every(x => s.got[x.id])) { s.bonus = true; this.give(DAILY_BONUS, 'All Tasks Completed'); }
    Settings.save();
    this.render();
  },
  /** a match you played to the end */
  onMatch(won) { this.add('play', 1); if (won) this.add('wins', 1); },
  give(n, title) {
    Settings.data.cubes = (Settings.data.cubes || 0) + n;
    Settings.save();
    this.toast(title, `You've earned <b>×${n}</b> ${n === 1 ? 'Cube' : 'Cubes'}!`);
    if (G.state === 'lobby') this.countTo(Settings.data.cubes);     // (elsewhere it runs up once you're back)
  },
  render() {
    const s = this.state();
    let left = 0, folding = false;
    for (const t of DAILY_TASKS.concat([{ id: 'bonus', goal: DAILY_TASKS.length, reward: DAILY_BONUS }])) {
      const r = this.rows[t.id];
      if (!r) continue;
      const p = t.id === 'bonus' ? DAILY_TASKS.filter(x => s.got[x.id]).length : s.p[t.id] || 0;
      const done = t.id === 'bonus' ? !!s.bonus : !!s.got[t.id];
      if (!done) left++;
      const key = p + '|' + done;
      if (key === r.key) continue;
      const fresh = r.key === null;
      r.key = key;
      r.el.classList.toggle('done', done);
      r.rw.innerHTML = done ? `<svg class="ok" viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg>` : '×' + t.reward + CUBE_ICON;
      r.bar.style.width = (p / t.goal * 100).toFixed(1) + '%';
      r.pg.textContent = p + ' / ' + t.goal;
      // a finished task leaves the panel (their ask, 2026-12-08: it's paid already): it folds away
      // if you're looking at it, else it's simply gone when you're back; a new day brings it back
      if (done) folding = this.dropRow(r, fresh || !this.on || $('tasks').classList.contains('shut')) || folding;
      else { r.el.getAnimations().forEach(a => a.cancel()); r.el.classList.remove('gone'); }
    }
    // all of them done: the whole panel goes until tomorrow's (once the last one has folded away)
    clearTimeout(this.allT);
    if (left > 0 || !folding) $('tasks').classList.toggle('alldone', left === 0);
    else this.allT = setTimeout(() => $('tasks').classList.toggle('alldone', DAILY_TASKS.every(x => this.state().got[x.id]) && !!this.state().bonus), 950);
  },
  /** a finished row away (true: it's folding away now, for a moment) */
  dropRow(r, quick) {
    if (r.el.classList.contains('gone')) return false;
    if (quick) { r.el.classList.add('gone'); return false; }
    const h = r.el.offsetHeight;
    r.el.animate([{ opacity: 1, height: h + 'px', translate: '0 0' }, { opacity: 0, height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px', translate: '-14px 0' }],
      { duration: 300, delay: 600, easing: 'cubic-bezier(0.61, 1, 0.88, 1)', fill: 'forwards' })
      .onfinish = () => { if (r.el.classList.contains('done')) r.el.classList.add('gone'); r.el.getAnimations().forEach(a => a.cancel()); };
    return true;
  },
  setCount(n) { this.shown = n; const e = $('cube-n'); if (e) e.textContent = n.toLocaleString(); },
  /** the count runs up to n, the cube hops */
  countTo(n) {
    const from = this.shown, t0 = performance.now(), el = $('cubes');
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    const step = now => {
      const k = Math.min(1, (now - t0) / 650);
      this.setCount(Math.round(from + (n - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  /** top centre: a green tick, the title and what you got, and a cube; they stack, each goes after
      a few seconds and the ones under it slide up */
  toast(title, html, icon) {
    const box = $('toasts'), el = document.createElement('div');
    el.className = 'tst';
    el.innerHTML = `<div class="okc"><svg viewBox="0 0 24 24"><path d="${CHECK_PATH}"/></svg></div><div><div class="tt">${title}</div><div class="ts">${html}</div></div>${icon || CUBE_ICON}`;
    box.appendChild(el);
    Sfx.play('roundWin', 0.45);
    const live = [...box.children].filter(c => !c._gone && c.id !== 'duels');      // (the challenges to you stay: social.js)
    if (live.length > 3) this.dropToast(live[0], true);
    setTimeout(() => this.dropToast(el), 4500);
  },
  dropToast(el, quick) {
    if (!el || el._gone) return;
    el._gone = true;
    const h = el.offsetHeight;
    el.animate([{ opacity: 1, transform: 'translateY(0)', height: h + 'px', marginBottom: '0px' },
      { opacity: 0, transform: 'translateY(-12px)', height: '0px', marginBottom: '-8px', paddingTop: '0px', paddingBottom: '0px' }],
    { duration: quick ? 160 : 320, easing: 'cubic-bezier(0.61, 1, 0.88, 1)', fill: 'forwards' }).onfinish = () => el.remove();
  },

  /** every frame: the count and the panel show in the lobby only */
  update(dt) {
    const away = G.uiOpen === 'vote';             // the toasts step aside for the map vote
    if (away !== this.away) { this.away = away; $('toasts').classList.toggle('away', away); }
    const show = G.state === 'lobby';
    if (show !== this.on) {
      this.on = show;
      $('cubes').classList.toggle('hidden', !show);
      $('tasks').classList.toggle('hidden', !show);
      this.render();
      this.clockT = 0;
      // cubes earned away from here run up as you come back
      if (show && this.shown !== Settings.data.cubes) setTimeout(() => { if (this.on) this.countTo(Settings.data.cubes); }, 450);
    }
    if (!show || (this.clockT = (this.clockT || 0) - dt) > 0) return;
    this.clockT = 1;
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const m = Math.max(0, Math.floor((next - now) / 60000)), txt = `new in ${Math.floor(m / 60)}h ${m % 60}m`;
    const c = $('tasks').querySelector('.clock');
    if (c.textContent !== txt) c.textContent = txt;
    this.render();                      // (past midnight: today's fresh tasks; otherwise nothing changes)
  }
};
