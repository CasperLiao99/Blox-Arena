/* =====================================================================
   playmenu.js — PLAY: every way to play as a big picture card (their ask,
   2026-12-10: "make the play UI the same typesetting as in these screenshot",
   Rivals' play screen). Rivals is the layout only: our own modes and names, in
   their UI style. A scrolling column: a grid of picture cards (1v1, 2v2, 3v3 on
   top, 4v4, 5v5, 1v1v1 under them, then 2v2v2 and the Shooting Range: since
   2026-12-16), Free For All tall on the right, where Rivals
   has Ranked), then a section bar and a wide banner for the server list. The
   pictures are our own characters and guns, posed and drawn once
   (UI.renderToImage), the first time it opens.
   ===================================================================== */
'use strict';

const PS_ICONS = {
  person: 'M12 12a4.6 4.6 0 1 0 0-9.2 4.6 4.6 0 0 0 0 9.2zm0 2.1c-4.6 0-8.3 2.3-8.3 5.2V21h16.6v-1.7c0-2.9-3.7-5.2-8.3-5.2z',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.9a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16zM8 8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8zm4 12c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.3 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6zm1.7-5.6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4z'
};
const psI = k => `<svg class="i" viewBox="0 0 24 24"><path d="${PS_ICONS[k]}"/></svg>`;

const PS_SKINS = ['#f5cd30', '#eab48c', '#c68b59', '#8d5a3b', '#f3d6bd', '#ffcf9e'];
const PS_PANTS = '#2b3445';
const PS_K = 0.55;          // (the places below are in big steps: the bodies are about 2.7 tall)
/* the pictures: who stands where (x, z; facing: a direction on the ground), holding what, and from
   where the camera looks. w x h: the picture's pixels (about twice the card's size). sky: its
   gradient, top to bottom; rim: the coloured back lights */
const PS_ART = {
  '1v1': { w: 460, h: 390, fov: 34, cam: [0.6, 4.6, 15], look: [0, 2.7, 0], sky: ['#3a6fd8', '#c06aa8'], rim: ['#3d8bff', '#ff5a52'],
    figs: [{ t: 'blue', w: 'ak', x: -2.9, z: 0, f: [1, 0.55] }, { t: 'red', w: 'shotgun', x: 2.9, z: -0.6, f: [-1, 0.5] }] },
  '2v2': { w: 460, h: 390, fov: 38, cam: [0.4, 5.4, 17], look: [0, 2.6, -1.4], sky: ['#5a4fd0', '#d46a8f'], rim: ['#3d8bff', '#ff5a52'],
    figs: [{ t: 'blue', w: 'ak', x: -3, z: 0.6, f: [1, 0.5] }, { t: 'blue', w: 'g17', x: -5.4, z: -3.4, f: [1, 0.3] },
      { t: 'red', w: 'sniper', x: 3.1, z: 0.2, f: [-1, 0.45] }, { t: 'red', w: 'mp', x: 5.6, z: -3.8, f: [-1, 0.3] }] },
  '3v3': { w: 460, h: 390, fov: 42, cam: [0.3, 6.2, 19], look: [0, 2.6, -3], sky: ['#2f8fa8', '#7a5ad0'], rim: ['#3d8bff', '#ff5a52'],
    figs: [{ t: 'blue', w: 'shotgun', x: -2.8, z: 1, f: [1, 0.5] }, { t: 'blue', w: 'ak', x: -5.6, z: -3, f: [1, 0.3] }, { t: 'blue', w: 'revolver', x: -3.6, z: -8, f: [1, 0.2] },
      { t: 'red', w: 'ak', x: 3, z: 0.6, f: [-1, 0.45] }, { t: 'red', w: 'g17', x: 6, z: -3.6, f: [-1, 0.3] }, { t: 'red', w: 'sniper', x: 3.8, z: -8.6, f: [-1, 0.2] }] },
  // (4v4, 5v5 and the three-sided ones: their ask, 2026-12-16)
  '4v4': { w: 460, h: 390, fov: 44, cam: [0.3, 6.6, 20], look: [0, 2.5, -4], sky: ['#3f78c8', '#b45a8c'], rim: ['#3d8bff', '#ff5a52'],
    figs: [{ t: 'blue', w: 'ak', x: -2.6, z: 1.2, f: [1, 0.5] }, { t: 'blue', w: 'shotgun', x: -5.4, z: -2.2, f: [1, 0.35] }, { t: 'blue', w: 'sniper', x: -3.2, z: -6.6, f: [1, 0.25] }, { t: 'blue', w: 'g17', x: -7, z: -9.4, f: [1, 0.2] },
      { t: 'red', w: 'mp', x: 2.8, z: 0.8, f: [-1, 0.45] }, { t: 'red', w: 'ak', x: 5.8, z: -2.8, f: [-1, 0.35] }, { t: 'red', w: 'revolver', x: 3.4, z: -7.2, f: [-1, 0.25] }, { t: 'red', w: 'shotgun', x: 7.4, z: -10, f: [-1, 0.2] }] },
  '5v5': { w: 460, h: 390, fov: 46, cam: [0.2, 7.2, 21], look: [0, 2.4, -5], sky: ['#2c6aa8', '#8a4fc0'], rim: ['#3d8bff', '#ff5a52'],
    figs: [{ t: 'blue', w: 'shotgun', x: -2.4, z: 1.6, f: [1, 0.5] }, { t: 'blue', w: 'ak', x: -5.2, z: -1.6, f: [1, 0.35] }, { t: 'blue', w: 'g17', x: -2.8, z: -5.4, f: [1, 0.3] },
      { t: 'blue', w: 'sniper', x: -6.6, z: -8.2, f: [1, 0.2] }, { t: 'blue', w: 'mp', x: -3.4, z: -11.4, f: [1, 0.2] },
      { t: 'red', w: 'ak', x: 2.6, z: 1.2, f: [-1, 0.45] }, { t: 'red', w: 'mp', x: 5.6, z: -2, f: [-1, 0.35] }, { t: 'red', w: 'shotgun', x: 3, z: -5.8, f: [-1, 0.3] },
      { t: 'red', w: 'revolver', x: 7, z: -8.8, f: [-1, 0.2] }, { t: 'red', w: 'sniper', x: 3.6, z: -12, f: [-1, 0.2] }] },
  '1v1v1': { w: 460, h: 390, fov: 36, cam: [0.4, 5, 16], look: [0, 2.6, -1.5], sky: ['#3a8a6a', '#c06aa8'], rim: ['#41d67a', '#ff5a52'],
    figs: [{ t: 'blue', w: 'ak', x: -3.4, z: 0.6, f: [1, 0.3] }, { t: 'red', w: 'shotgun', x: 3.4, z: 0.2, f: [-1, 0.3] }, { t: 'green', w: 'sniper', x: 0, z: -5.4, f: [0, 1] }] },
  '2v2v2': { w: 460, h: 390, fov: 42, cam: [0.3, 6.2, 19], look: [0, 2.5, -3.5], sky: ['#2f8f7a', '#7a5ad0'], rim: ['#41d67a', '#3d8bff'],
    figs: [{ t: 'blue', w: 'ak', x: -3.4, z: 1, f: [1, 0.3] }, { t: 'blue', w: 'g17', x: -6, z: -2.4, f: [1, 0.25] },
      { t: 'red', w: 'mp', x: 3.4, z: 0.6, f: [-1, 0.3] }, { t: 'red', w: 'revolver', x: 6.2, z: -2.8, f: [-1, 0.25] },
      { t: 'green', w: 'shotgun', x: -1.2, z: -6.6, f: [0.2, 1] }, { t: 'green', w: 'sniper', x: 1.6, z: -8.8, f: [-0.1, 1] }] },
  ffa: { w: 592, h: 790, fov: 36, cam: [0.2, 5.2, 17], look: [0, 3.2, -3], sky: ['#6d3fd0', '#e07a9a'], rim: ['#a78bfa', '#ffd24a'],
    figs: [{ t: 'yellow', w: 'shotgun', x: -1.9, z: 3.6, f: [0.6, -1] }, { t: 'blue', w: 'ak', x: 2.6, z: 1.6, f: [-1, 0.3] },
      { t: 'green', w: 'sniper', x: -3.8, z: -3.2, f: [1, 0.4] }, { t: 'red', w: 'mp', x: 3.8, z: -5.4, f: [-0.6, 1] }, { t: 'ffa', w: 'revolver', x: 0, z: -10, f: [0.2, 1] }] },
  range: { w: 1050, h: 292, fov: 28, cam: [0, 4.6, 24], look: [0, 2.8, -4], sky: ['#5aa8e8', '#cfe6f7'], rim: ['#ffffff', '#9fd0ff'],
    figs: [{ t: 'blue', w: 'sniper', x: -15, z: 0, f: [1, 0.18] },
      { dummy: true, x: 3, z: -3, f: [-1, 0.35] }, { dummy: true, x: 8.5, z: -7, f: [-1, 0.35] }, { dummy: true, x: 14, z: -11, f: [-1, 0.35] }, { dummy: true, x: 19.5, z: -15, f: [-1, 0.35] }] },
  servers: { w: 1500, h: 370, fov: 22, cam: [0, 3.4, 30], look: [0, 2.6, 0], sky: ['#e2814a', '#f3c36b'], rim: ['#ffd24a', '#ff8a5a'],
    figs: [{ t: 'green', x: -10.5, z: -2, f: [0.4, 1], base: 'dance', at: 0.4 }, { t: 'blue', w: 'ak', x: -6.6, z: 0.8, f: [0.2, 1] },
      { t: 'yellow', x: -2.9, z: -1.2, f: [0, 1], base: 'dance', at: 1.3 }, { t: 'ffa', w: 'knife', x: 0.8, z: 1.6, f: [-0.1, 1] },
      { t: 'red', w: 'g17', x: 4.4, z: -1, f: [-0.3, 1] }, { t: 'blue', x: 8.1, z: 0.6, f: [-0.4, 1], base: 'dance', at: 2.1 }, { t: 'green', w: 'shotgun', x: 11.7, z: -2.4, f: [-0.5, 1] }] }
};

const PlayMenu = {
  el: null, pics: {},

  init() {
    const el = this.el = $('playscr');
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ps]');
      if (b && el.contains(b)) this.act(b.dataset.ps, b);
    });
    el.addEventListener('mouseover', e => { const b = e.target.closest('.ps-card, .ps-ban'); if (b && b !== this.hov) { this.hov = b; Sfx.play('hover', 0.4); } });
    addEventListener('keydown', e => { if (e.code === 'Escape' && G.uiOpen === 'play' && !Chat.isTyping()) this.close(); });
  },

  open() {
    if (G.state !== 'lobby' || G.uiOpen || Menus.onPad()) return;
    G.uiOpen = 'play';
    Input.unlock();
    this.render();
    const el = this.el;
    clearTimeout(el._t);
    el.classList.remove('hidden', 'out', 'in');
    void el.offsetWidth; el.classList.add('in');
    Sfx.play('click', 0.6);
    this.drawPics();
  },
  close(quiet) {
    if (G.uiOpen !== 'play') return;
    G.uiOpen = null;
    const el = this.el;
    el.classList.remove('in'); el.classList.add('out');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 170);
    if (!quiet) Sfx.play('click', 0.5);
  },
  act(k, b) {
    if (k === 'close') { this.close(); return; }
    if (k === 'info') { b.closest('.ps-sec').classList.toggle('open'); Sfx.play('click', 0.4); return; }
    if (k === 'servers') {
      if (!Net.online) { UI.toast('Play online to see the servers.'); return; }
      this.close(true); UI.openServers(); return;
    }
    this.close(true);
    Menus.play(k);          // the online queue (bots offline), or the Shooting Range
  },

  render() {
    const card = (id, cls, inner) => `<button class="ps-card ${cls || ''}" data-ps="${id}" data-pic="${id}"><img class="ps-pic" alt="" draggable="false">${inner}</button>`;
    const n = k => `<span class="ps-n">${psI('person')}${k}</span>`;
    const ffaMin = FFA_TIME / 60;
    this.el.innerHTML = '<div class="ps-bg" data-ps="close"></div><div class="ps-col">'
      + '<div class="ps-grid" style="--i:0">'
      + card('1v1', '', `<b class="ps-t">1v1</b>${n(2)}`)
      + card('2v2', '', `<b class="ps-t">2v2</b>${n(4)}`)
      + card('3v3', '', `<b class="ps-t">3v3</b>${n(6)}`)
      + card('4v4', '', `<b class="ps-t">4v4</b>${n(8)}`)
      + card('5v5', '', `<b class="ps-t">5v5</b>${n(10)}`)
      + card('1v1v1', '', `<b class="ps-t">1v1v1</b><span class="ps-s">Three sides</span>${n(3)}`)
      + card('2v2v2', '', `<b class="ps-t">2v2v2</b><span class="ps-s">Three sides</span>${n(6)}`)
      + card('range', 'ps-wide', `<b class="ps-t">Shooting Range</b><span class="ps-s">Warm up on the targets, on your own</span>${n(1)}`)
      + card('ffa', 'ps-tall', `<div class="ps-top"><b class="ps-t">Free For All</b><span class="ps-s">Everyone for themselves</span></div>`
        + `<div class="ps-foot"><b>Join any time</b><span>A server of its own · ${ffaMin} minutes · most points wins</span></div>${n(12)}`)
      + '</div>'
      + '<div class="ps-sec" style="--i:1">'
      + `<div class="ps-h">${psI('globe')}<span>Play with other people</span><button class="ps-info" data-ps="info" title="More">i</button></div>`
      + '<div class="ps-more">Modes above find you players from every server (bots when you\'re offline). Free For All takes you into a server of its own, whose match you can join while it\'s on. To play with the people in your own server, step on a queue pad in the lobby together.</div>'
      + `<button class="ps-ban" data-ps="servers" data-pic="servers"><img class="ps-pic" alt="" draggable="false"><b class="ps-t">Server List</b>`
      + `<span class="ps-s">Join another server, or a friend's private one</span><span class="ps-pill${Net.online ? '' : ' off'}">${Net.online ? 'Online' : 'Offline'}</span></button>`
      + '</div></div>'
      + `<button class="ms-x ps-x" data-ps="close" title="Close (Esc)">${svgI('close')}</button>`;
    for (const k in this.pics) this.showPic(k);
  },

  // ------------------------------------------------------------ the pictures
  /** drawn one a frame (opening doesn't hitch), then kept for good */
  drawPics() {
    const todo = Object.keys(PS_ART).filter(k => !(k in this.pics));
    const step = () => {
      const k = todo.shift();
      if (!k) return;
      try { this.pics[k] = this.drawPic(k); } catch (e) { console.warn('play picture', k, e); this.pics[k] = ''; }
      this.showPic(k);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  showPic(k) {
    if (!this.pics[k]) return;
    this.el.querySelectorAll(`[data-pic="${k}"] > .ps-pic`).forEach(img => { img.src = this.pics[k]; img.classList.add('on'); });
  },
  /** a lit stage: sky, floor, sun with shadows, two coloured rims */
  stage() {
    if (this._st) return this._st;
    const s = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0x4a5060, 0.6); s.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 0.95);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 });
    sun.shadow.bias = -0.0006;
    s.add(sun, sun.target);
    const rimA = new THREE.DirectionalLight(0xffffff, 0.9), rimB = new THREE.DirectionalLight(0xffffff, 0.9);
    s.add(rimA, rimB);
    // the floor: light tiles, like the arenas'
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#c9ced6'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#a9b0bb'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 0, 3, 128);
    g.fillStyle = '#bcc2cb'; g.fillRect(60, 30, 8, 68); g.fillRect(30, 60, 68, 8);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(60, 60); tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    s.add(floor);
    return (this._st = { s, sun, rimA, rimB, floor });
  },
  skyTex(top, bottom) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    return t;
  },
  drawPic(k) {
    const A = PS_ART[k], st = this.stage(), s = st.s;
    const grp = new THREE.Group(), made = [];
    let seed = k.length * 7 + 3;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (const f of A.figs) {
      const colors = f.dummy ? { skin: '#e8e2d6', shirt: '#d65a4a', pants: '#5b6270' }
        : { skin: PS_SKINS[Math.floor(rnd() * PS_SKINS.length)], shirt: TEAMS[f.t].shirt, pants: PS_PANTS };
      const rig = Assets.makeRig('r15', colors), an = new Animator(rig);
      an.layer('base'); an.layer('upper');
      an.trackVisibility({ LeftItem: 0, GunMag: 1, GunPin: 1, RightGrip: 1 });
      an.play('base', f.base || 'idle', { fade: 0 });
      if (f.w && WEAPON_CLIPS[f.w]) an.play('upper', WEAPON_CLIPS[f.w].tp, { fade: 0 });
      an.update(f.at || 0.35); an.apply();
      const att = f.w ? attachWeapon(rig, f.w) : null;
      rig.root.position.set(f.x * PS_K, 0, f.z * PS_K);
      rig.root.rotation.y = Math.atan2(-f.f[0], -f.f[1]);       // (a rig faces -z: turned to face f)
      Assets.setShadows(rig, true);
      if (att) for (const o of att.objects) o.traverse(m => { if (m.isMesh) m.castShadow = true; });
      grp.add(rig.root);
      made.push(att);
    }
    s.add(grp);
    const sky = this.skyTex(A.sky[0], A.sky[1]);
    s.background = sky;
    s.fog = new THREE.Fog(new THREE.Color(A.sky[1]), 26, 90);
    st.sun.position.set(-14, 30, 18); st.sun.target.position.set(0, 0, -4);
    st.rimA.color.set(A.rim[0]); st.rimA.position.set(-20, 8, -16);
    st.rimB.color.set(A.rim[1]); st.rimB.position.set(20, 8, -16);
    grp.updateMatrixWorld(true);
    const cam = new THREE.PerspectiveCamera(A.fov, A.w / A.h, 0.1, 300);
    cam.position.set(A.cam[0] * PS_K, A.cam[1] * PS_K, A.cam[2] * PS_K);
    cam.lookAt(A.look[0] * PS_K, A.look[1] * PS_K, A.look[2] * PS_K);
    const url = UI.renderToImage(s, cam, A.w, A.h, false);
    s.remove(grp);
    s.background = null; s.fog = null; sky.dispose();
    for (const att of made) detachWeapon(att);
    return url;
  }
};
