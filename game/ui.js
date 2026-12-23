/* =====================================================================
   ui.js — HUD, overlays (log in, map vote, weapon picker, avatar, menu,
   results), nametags, chat bubbles. DOM is touched only on change.
   ===================================================================== */
'use strict';

const HOURGLASS_PATH = 'M5 2h14v2h-1.3c-.3 3-2.2 5.5-4.4 8 2.2 2.5 4.1 5 4.4 8H19v2H5v-2h1.3c.3-3 2.2-5.5 4.4-8C8.5 9.5 6.6 7 6.3 4H5z';
const SHUFFLE_SVG ='<svg viewBox="0 0 24 24" width="64" height="64" fill="#3b4252"><path d="M17 3l4 4-4 4V8h-2.6l-2.6 3.2-1.3-1.6L13 6h4V3zM3 7h4.4l7.4 9H17v-3l4 4-4 4v-3h-3.2L6.4 9H3V7zm0 10h3.4l2.2-2.7 1.3 1.6L7.4 19H3v-2z"/></svg>';
const SKULL_PATH = 'M12 2C6.9 2 3 5.6 3 10.3c0 2.7 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h2v-2h2v2h2v-2h2v2h2a1 1 0 0 0 1-1v-2.9c1.7-1.2 3-3.1 3-5.8C21 5.6 17.1 2 12 2zM8.5 13.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z';
/** the arc that points at whoever hit you: part of a ring round the crosshair (centre 64,176 in
    this box), an arrowhead on its outside */
const DMG_ARC_SVG = '<svg viewBox="0 0 128 44"><path d="M5.3 10.1A176 176 0 0 1 122.7 10.1" fill="none" stroke="rgb(255,59,59)" stroke-width="7" stroke-linecap="round"/>'
  + '<path d="M54 -2 64 -14 74 -2z" fill="rgb(255,59,59)"/></svg>';

// name tags: full size at TAG_NEAR metres from the camera, smaller further (as far as TAG_K's first), bigger nearer (its
// second); none past TAG_FAR (Roblox's NameDisplayDistance, 100 studs). Bubbles shrink the same way, within BUB_K
const TAG_NEAR = 10, TAG_K = [0.45, 1.6], TAG_FAR = 50, BUB_K = [0.5, 1.25];
/* the settings that only change how the page looks (UI.applyLook) */
const UI_LOOK_KEYS = ['hideHud', 'hideTasks', 'padHud', 'hpSide', 'ammoSide', 'keysShow', 'darkBlinds'];

const UI = {
  icons: {}, mapThumbs: {}, el: {}, last: {}, scale: 1, fpsAcc: 0, fpsN: 0, hurtT: 0, flashT: 0, flashMax: 1, hmT: 0, spread: 0,
  promptHtml: null, losT: 0, toastT: 0, picker: null, hotT: 0,

  init() {
    const ids = ['hud', 'score', 'pill', 'killfeed', 'hpbox', 'hp-num', 'hp-bar', 'ammo', 'ammo-cur', 'ammo-max', 'ammo-name',
      'hotbar', 'crosshair', 'hitmarker', 'prompt', 'banner', 'banner-t', 'banner-s', 'spec', 'spec-who', 'hurt', 'flash', 'scope',
      'lockhint', 'hint-range', 'board', 'vote', 'vote-top', 'vote-maps', 'vsbar', 'vs-row', 'vs-count',
      'picker', 'pk-title', 'pk-timer', 'pk-slots', 'pk-slotname', 'pk-grid', 'pk-sub', 'pk-keep',
      'menu', 'results', 'r-title', 'r-sub', 'r-score', 'r-card', 'r-t', 'nametags', 'bubbles', 'cook', 'toast',
      'rld', 'rld-ring', 'rld-bullets', 'rld-fill', 'rld-arrow', 'rld-clock', 'm-body', 'bowchg', 'bc-pct', 'bc-fill',
      'lowhp', 'adsvig', 'dmgdir', 'roundbox', 'mpoint', 'killer', 'swap', 'curtain', 'boardbg', 'pkblur', 'spec-keys'];
    for (const id of ids) this.el[id] = $(id);
    // the whole UI scales with the window, keeping its shape, like Roblox's Scale (their ask,
    // 2026-12-09): laid out for 1366 x 768, the page's zoom (--ui, index.html) fits it to yours.
    // Anything placed by screen coordinates on the zoomed page divides them by this.scale
    const uiScale = () => {
      this.scale = uiFit(innerWidth, innerHeight);
      document.documentElement.style.setProperty('--ui', this.scale.toFixed(3));
    };
    uiScale(); addEventListener('resize', uiScale);
    this.makeIcons();
    this.makeMapThumbs();
    this.buildCrosshair();
    this.applyLook();
    $('btn-menu').onclick = () => { if (G.uiOpen === 'menu') this.toggleMenu(false); else GameMenu.toggle(); };      // (Roblox's menu: gamemenu.js)
    $('btn-chat').onclick = () => Chat.toggle();
    $('btn-servers').onclick = () => { if (G.uiOpen === 'servers') this.closeServers(); else this.openServers(); };
    $('sv-close').onclick = () => this.closeServers();
    $('servers').addEventListener('mousedown', e => { if (e.target.id === 'servers') this.closeServers(); });
    // the player list: a row clicked opens that player's card beside it (social.js). The list is drawn
    // again twice a second, so the click is caught on the list, not on the rows
    $('plist').addEventListener('mousedown', e => {
      const r = e.target.closest('.pr[data-id]');
      if (r && G.state === 'lobby' && !G.uiOpen && e.button === 0) { e.preventDefault(); Social.openCard(r); this.plistT = 0; }
    });
    // (a click beside it shuts one you opened yourself; not the pick a match gives you: a stray click or tap mustn't end that)
    this.el['pk-keep'].onclick = () => { if (this.picker && this.picker.closable && !this.picker.done) this.closePicker(false); };
    this.el.picker.addEventListener('mousedown', e => { if (e.target === this.el.picker && this.picker && this.picker.closable && this.picker.mode !== 'match') this.closePicker(false); });
    // (on touch the gear opens its pill first, as their Rivals video's: close, Settings, edit the button layout. mobile.js)
    $('btn-gear').onclick = () => { if (Input.scheme === 'touch' && typeof Mobile !== 'undefined') Mobile.gear(!Mobile.gearOn); else this.toggleMenu(true); };
    $('btn-leave').onclick = () => { if (G.state === 'match') Match.leave(); else if (G.state === 'range') Range.backToLobby(); else if (G.state === 'spec') Spec.stop(); };
    // spectating: the bar's arrows, for the cursor that shows then (match.js, spectate.js read them: takeSpecTap)
    $('spec-prev').onclick = () => { this.specTap = -1; };
    $('spec-next').onclick = () => { this.specTap = 1; };
    // weapon stats count in matches only (range dummies don't count)
    Combat.onKill.push((v, k, w) => {
      if (k && k.isPlayer && v !== k && G.state === 'match' && !Net.ps && WEAPON_DEFS[w]) { this.wst(w).k++; Settings.save(); Progress.conTick(w, 'e'); }   // (not in a private server)
    });
    $('m-resume').onclick = () => this.toggleMenu(false);
    $('m-leave').onclick = () => { this.toggleMenu(false); if (G.state === 'match') Match.leave(); else if (G.state === 'range') Range.backToLobby(); else if (G.state === 'spec') Spec.stop(); };
    $('r-again').onclick = () => Match.playAgain();
    $('r-lobby').onclick = () => Match.backToLobby();
    this.el.swap.onclick = () => Match.swapKey(true);       // (as M: the FFA server's shield too)
    SetUI.init();                                  // (Settings: settings_ui.js)
    // a strip that scrolls sideways (the Pass's tiers): the mouse wheel scrolls it, no Shift needed (their ask, 2026-12-17)
    addEventListener('wheel', e => this.wheelSide(e), { passive: false });
    $('tr-fps').classList.toggle('hidden', !Settings.data.showFps);
    addEventListener('keydown', e => {
      if (Chat.isTyping() || G.uiOpen === 'auth') return;
      if (e.code === 'Escape') {
        if (G.uiOpen === 'picker') this.closePicker(false);
        else if (G.uiOpen === 'servers') this.closeServers();
        else if (G.uiOpen === 'menu') this.toggleMenu(false);
        // nothing open: the Esc menu, as Roblox's (their ask, 2026-12-17: gamemenu.js; Settings is its tab). The Map Studio's Esc is its own (studio.js key)
        else if (!G.uiOpen && G.state !== 'studio') GameMenu.open();
      }
      // (what the key is bound to, Hotkeys: binds.js)
      if (G.uiOpen === 'picker' && this.picker && !e.repeat) for (const g of Binds.of(e.code)) {
        const m = /^Digit([1-4])$/.exec(g);
        if (m) this.pickSlot(+m[1] - 1);
        if (this.picker && this.picker.closable && g === this.picker.key) { this.closePicker(false); break; }
      }
    });
    document.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => Sfx.play('hover', 0.5)));
  },

  // ------------------------------------------------------------ offscreen renders
  renderToImage(scene, cam, w, h, transparent, fade, type) {
    const r = World.renderer;
    const rt = new THREE.WebGLRenderTarget(w, h);
    rt.texture.encoding = THREE.sRGBEncoding;
    const oldColor = r.getClearColor(new THREE.Color()), oldAlpha = r.getClearAlpha();
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, transparent ? 0 : 1);
    r.clear();
    r.render(scene, cam);
    const buf = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    r.setRenderTarget(null);
    r.setClearColor(oldColor, oldAlpha);
    rt.dispose();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    // fade: the bottom third fades out (the Fists' forearms run on out of the picture)
    if (fade) for (let y = Math.floor(h * 0.66); y < h; y++) {
      const a = Math.max(0, 1 - (y - h * 0.66) / (h * 0.34));
      for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) img.data[i] *= a;
    }
    g.putImageData(img, 0, 0);
    return type ? c.toDataURL(type, 0.86) : c.toDataURL('image/png');      // (type: another kind, a JPEG for a map's picture)
  },

  /** two pictures per weapon: `icons` side on (weapon picker, range panel) and `hotIcons` for
      the hotbar, posed the Rivals way: left side toward you, muzzle up to the LEFT (primaries
      steeply, pistols a little), turned a little away, in perspective. They fill the slot.
      only: just that weapon (the Fists after an avatar change) */
  makeIcons(only) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1.0); dl.position.set(2, 3, 4); scene.add(dl);
    // the hotbar pictures also get a cool light from behind: a dark gun's edges show on the dark slot
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9); rim.position.set(-3, 2.5, -3);
    this.hotIcons = this.hotIcons || {};
    for (const id in WEAPON_DEFS) {
      if (only && id !== only) continue;
      const def = WEAPON_DEFS[id], grp = new THREE.Group(), nade = def.cls === 'grenade';
      let fit = null, bowAtt = null;
      if (def.model) {
        const parts = Assets.weaponParts(def.model);
        crossPair(def, parts);                       // (the Daggers: the pair, crossed)
        if (def.cls === 'bow') bowAtt = Bow.drawn(parts);      // (the Bow at full draw: bow.js)
        for (const k in parts) grp.add(parts[k]);
        grp.rotation.set(0, nade ? 0.4 : -Math.PI / 2, def.cls === 'knife' ? 0.5 : 0);
        // (the Bow, side on, stands tall and thin in this wide picture: tipped back 65 degrees instead, its
        // arrow pointing up to the right; Progress.wrapIcon's wrapped ones the same)
        if (def.cls === 'bow') grp.rotation.set(0, -Math.PI / 2, 1.13, 'ZYX');
      } else fit = this.addFists(grp);
      scene.add(grp);
      this.icons[id] = this.shoot(scene, grp, 256, 128, 0, fit);
      // turn first (Y: left side to us, muzzle left and a little away), then tip the muzzle up in
      // the picture (Z, clockwise), then lean the top toward us (X). Grenades stand upright.
      // (the Daggers' crossed pair stands points up)
      const tilt = def.cls === 'knife' ? 0.75 : def.cls === 'daggers' ? Math.PI / 2 : def.slot === 0 ? 0.62 : 0.2;
      if (def.model) grp.rotation.set(nade ? 0.2 : 0.15, nade ? 0.5 : Math.PI / 2 - 0.35, nade ? -0.1 : -tilt, 'XZY');
      scene.add(rim);
      // (the Fists stay orthographic: in perspective the forearms coming at you would loom)
      this.hotIcons[id] = this.shoot(scene, grp, 256, 256, fit ? 0 : nade ? 1.2 : 1.04, fit);
      scene.remove(rim, grp);
      if (bowAtt) Bow.release(bowAtt);
    }
  },
  /** grp framed in a w x h picture: persp = margin, with a narrow perspective camera (the
      hotbar), else orthographic. fit(): the box to frame instead of all of grp (the Fists) */
  shoot(scene, grp, w, h, persp, fit) {
    grp.updateMatrixWorld(true);
    const box = fit ? fit() : new THREE.Box3().setFromObject(grp);
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const aspect = w / h;
    let cam;
    if (persp) {
      const fov = 26, half = Math.max(size.x / aspect, size.y) * 0.5 * persp;
      cam = new THREE.PerspectiveCamera(fov, aspect, 0.01, 50);
      cam.position.set(ctr.x, ctr.y, ctr.z + size.z / 2 + half / Math.tan(fov * Math.PI / 360));
    } else {
      const half = Math.max(size.x / aspect, size.y) * 0.56;
      cam = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.01, 20);
      cam.position.set(ctr.x, ctr.y, ctr.z + 5);
    }
    cam.lookAt(ctr);
    return this.renderToImage(scene, cam, w, h, true, !!fit);
  },
  /** the Fists' picture: the first-person arms themselves (same meshes, plain avatar colours),
      the two forearms stood up side by side with the fists on top leaning in a little (a guard),
      seen at a slight angle. (Their in-hand pose splays them to the screen corners: no good
      here.) Returns the box to frame: the fists and the top of the forearms (the rest fades out) */
  addFists(grp) {
    const S = Settings.data, pick = { Skin: S.skin || '#f5cd30', Shirt: S.shirt || '#2f6fdb', Pants: S.pants || '#2b3445' };
    const rig = Assets.makeRig('vm', { skin: pick.Skin, shirt: pick.Shirt, pants: pick.Pants });
    for (const role in rig.roles) { const mat = Assets.material(role, pick[role] || pick.Shirt); for (const m of rig.roles[role]) m.material = mat; }
    rig.root.updateMatrixWorld(true);
    const J = rig.joints, d = new THREE.Vector3(), to = new THREE.Vector3(), w = new THREE.Vector3();
    for (const [arm, hand, side] of [['VM_R_Arm', 'VM_R_Hand', 1], ['VM_L_Arm', 'VM_L_Hand', -1]]) {
      if (!J[arm] || !J[hand]) continue;
      d.copy(J[hand].getWorldPosition(w)).sub(J[arm].getWorldPosition(new THREE.Vector3())).normalize();   // elbow -> wrist at rest
      J[arm].quaternion.setFromUnitVectors(d, to.set(-side * 0.22, 1, 0).normalize());
      J[arm].position.set(side * 0.38, 0, 0);
    }
    rig.root.rotation.set(0.12, 0.3, 0, 'YXZ');
    grp.add(rig.root);
    const fit = () => {
      const box = new THREE.Box3(), b = new THREE.Box3();
      for (const m of rig.roles.Skin || []) box.union(b.setFromObject(m));
      const s = box.getSize(new THREE.Vector3());
      box.min.y -= s.y * 1.1; box.min.x -= s.x * 0.08; box.max.x += s.x * 0.08;
      return box;
    };
    fit.rig = rig;               // (the Fists' wrap goes on its hands)
    return fit;
  },

  makeMapThumbs() { for (const m of MAPS.arenas) this.makeMapThumb(m); },
  /** a map's picture (the vote's): made again for a map from the Map Studio (mapstore.js). w, h, type: one that size and
      kind, given back and not kept (the Map Studio's page's, for Create's cards: studiopage.js) */
  makeMapThumb(m, w, h, type) {
    {
      const scene = new THREE.Scene(), R = Math.max(m.size[0], m.size[1]);
      // (a map with a Lighting of its own (lighting.js): its hour, its sun, its ambient)
      const L = Lighting.still(m), dl = new THREE.DirectionalLight(0xfff2e0, 1.2);
      dl.position.set(30, 50, 20);
      scene.background = L ? L.sky : new THREE.Color(m.theme.skyHorizon || '#cfe7ff');
      if (L) { scene.add(new THREE.AmbientLight(L.amb, 1)); dl.color.copy(L.c); dl.intensity = L.I * 0.75; dl.position.copy(L.sun).multiplyScalar(60); } else scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x7d828c, 1.0));
      scene.add(dl);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(400, R * 3), Math.max(400, R * 3)), new THREE.MeshLambertMaterial({ color: m.theme.ground || '#7cb368' }));
      ground.rotation.x = -Math.PI / 2; scene.add(ground);
      const geos = [], tc = m.boxes.find(isThumbCam);
      for (const mesh of World.meshesFor(m.boxes.some(isCam) ? m.boxes.filter(b => !isCam(b)) : m.boxes)) { geos.push(mesh.geometry); scene.add(mesh); }
      const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, Math.max(400, R * 4));      // (a big map from the Studio: all of it)
      // (where it's taken from (their ask, 2026-12-21): the map's ThumbnailCamera, else the Map Studio's camera as it was
      // published (pcam), else from up over a corner)
      const pc = m.pcam, okN = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
      if (tc) {
        cam.position.set(tc[0], tc[1], tc[2]);
        const o = Array.isArray(tc[11]) ? tc[11] : [0, 0, 0];
        cam.quaternion.setFromEuler(new THREE.Euler(o[0] * Math.PI / 180, o[1] * Math.PI / 180, o[2] * Math.PI / 180, 'YXZ'));
        cam.fov = clamp(+tc[12].fov || 70, 1, 120);
      } else if (pc && okN(pc.p, 3) && okN(pc.q, 4)) {
        cam.position.fromArray(pc.p); cam.quaternion.fromArray(pc.q).normalize();
        cam.fov = clamp(+pc.f || 70, 1, 120);
      } else {
        cam.position.set(R * 0.55, R * 0.62, R * 0.78);
        cam.lookAt(0, 0, 0);
      }
      cam.updateProjectionMatrix();
      const url = this.renderToImage(scene, cam, w || 384, h || 216, false, false, type);
      if (!w) this.mapThumbs[m.id] = url;
      geos.forEach(g => g.dispose());
      ground.geometry.dispose(); ground.material.dispose();
      return url;
    }
  },

  /** a cross with an optional centre dot (a ring only if you turn the Circle on); built from the
      crosshair settings (Settings, Crosshair) */
  buildCrosshair() {
    this.ch = this.chParts(this.el.crosshair, 1);
    this.chArms = this.ch.arms;
    this.last.ch = null; this.last.chRot = null;
  },
  /** the crosshair's parts in el (the game's, or the Settings picture's; z: one screen pixel there):
      four bars, a dot, a ring. Returns the bars and their size, for chPlace */
  chParts(el, z) {
    const S = Settings.data, k = S.chScale || 1;
    const px = v => Math.max(1, Math.round(v * k)) * z;
    const L = px(S.chSize), T = px(S.chThick), o = S.chOutline ? `0 0 0 ${z}px rgba(0,0,0,.85)` : 'none';
    el.innerHTML = '';
    const on = [S.chTop, S.chBottom, S.chLeft, S.chRight], arms = [];
    [[T, L], [T, L], [L, T], [L, T]].forEach(([w, h], i) => {
      const a = document.createElement('i');
      Object.assign(a.style, { left: '0', top: '0', width: w + 'px', height: h + 'px', background: S.chColor, boxShadow: o, opacity: 1 - (S.chAlpha || 0),
        borderRadius: S.chShape === 'round' ? Math.min(w, h) / 2 + 'px' : '0', display: S.chBars && on[i] ? '' : 'none' });
      el.appendChild(a); arms.push(a);
    });
    const d = px(S.chDotSize), dot = document.createElement('i');
    Object.assign(dot.style, { width: d + 'px', height: d + 'px', left: -d / 2 + 'px', top: -d / 2 + 'px', background: S.chDotColor, boxShadow: o,
      opacity: 1 - (S.chDotAlpha || 0), borderRadius: S.chDotShape === 'square' ? '0' : '50%', display: S.chDot ? '' : 'none' });
    el.appendChild(dot);
    // (the ring: a <b>, so the bars' look (#crosshair i) isn't on it)
    const R = px(S.chCircleSize), ct = px(S.chCircleThick), ring = document.createElement('b');
    Object.assign(ring.style, { position: 'absolute', left: -R + 'px', top: -R + 'px', width: 2 * R + 'px', height: 2 * R + 'px', boxSizing: 'border-box',
      border: `${ct}px solid ${S.chCircleColor}`, borderRadius: '50%', opacity: 1 - (S.chCircleAlpha || 0), display: S.chCircle ? '' : 'none',
      boxShadow: S.chOutline ? `0 0 0 ${z}px rgba(0,0,0,.85), inset 0 0 0 ${z}px rgba(0,0,0,.85)` : 'none' });
    el.appendChild(ring);
    return { arms, L, T };
  },
  /** the bars, gap pixels out from the middle */
  chPlace(c, gap) {
    const [t, b, l, r] = c.arms, L = c.L, h = c.T / 2;
    t.style.transform = `translate(${-h}px, ${-gap - L}px)`; b.style.transform = `translate(${-h}px, ${gap}px)`;
    l.style.transform = `translate(${-gap - L}px, ${-h}px)`; r.style.transform = `translate(${gap}px, ${-h}px)`;
  },
  /** the settings that are a look: classes on the page, colours, sizes (Settings; UI.applySetting) */
  applyLook() {
    const d = Settings.data, b = document.body.classList;
    b.toggle('hidehud', !!d.hideHud); b.toggle('hidetasks', !!d.hideTasks); b.toggle('padhud', !!d.padHud);
    b.toggle('hp-right', d.hpSide === 'right'); b.toggle('ammo-left', d.ammoSide === 'left'); b.toggle('nokeys', !d.keysShow);
    const hm = this.el.hitmarker.style;
    hm.setProperty('--hm-c', d.hmColor); hm.setProperty('--hm-cc', d.hmCritColor);
    hm.setProperty('--hm-o', String(1 - (d.hmAlpha || 0))); hm.setProperty('--hm-co', String(1 - (d.hmCritAlpha || 0)));
    hm.setProperty('scale', String(d.hmScale || 1)); hm.setProperty('rotate', (d.hmRot || 0) + 'deg');
    const sc = this.el.scope;
    if (!sc.querySelector('.sc-dot')) sc.innerHTML = '<i class="sc-dot"></i>';
    sc.style.setProperty('--sc', d.scColor); sc.classList.toggle('nobars', !d.scBars); sc.classList.toggle('dot', !!d.scDot);
    const dl = $('damage-layer').style;
    dl.setProperty('--dmg-c', d.dmgColor); dl.setProperty('--dmg-cc', d.dmgCritColor);
    this.el.flash.style.background = d.darkBlinds ? '#000' : '#fff';
  },

  /** reload HUD: phase 1 = ring + bullets filling while the new mag goes in,
      phase 2 = the bar running down for the rest of the reload (switching skips it) */
  updateReload(p) {
    const r = p.alive && (G.cam.mode === 'fp' || PlayerCtl.tpFight) ? p.reloadProgress() || p.cooldownProgress() : null;
    const key = r ? r.phase + ':' + Math.round(r.p * 60) : 'none';
    if (key === this.last.rld) return;
    this.last.rld = key;
    this.el.rld.classList.toggle('hidden', !r);
    if (!r) return;
    // phase 1: arrow ring fills up while the bullets go in; phase 2: a clock whose ring
    // (and the bar) run down for the rest of the reload
    const C = 119.4;
    this.el['rld-ring'].setAttribute('stroke-dashoffset', String(C * (1 - r.p)));
    const loading = r.phase === 1;
    this.el['rld-bullets'].style.display = loading ? '' : 'none';
    this.el['rld-arrow'].style.display = loading ? '' : 'none';
    this.el['rld-clock'].style.display = loading ? 'none' : '';
    this.el.rld.classList.toggle('cool', !loading);
    this.el['rld-fill'].style.width = Math.round(r.p * 100) + '%';
  },

  /** the Bow drawn: how far it's charged, under the crosshair (their ask, 2026-12-14, with a video of Rivals'):
      the step it's at, 100% grey, 125% green, 150% yellow, 200% red, over a bar filling in that colour as it
      draws. Each step up pumps it (bigger and back: CSS bcPump); at 200% it shakes, a new jolt 30 times a second.
      Let go, it pumps again with a white edge on the bar and stays a moment, still, then goes (bowShot) */
  updateCharge(p) {
    const ch = p.weapon && p.weapon.charge, el = this.el.bowchg, B = this.bc || (this.bc = { step: -1, shotAt: 0, shakeAt: 0 });
    const on = !!ch && p.alive && p.drawing && (G.cam.mode === 'fp' || PlayerCtl.tpFight), now = performance.now();
    if (on) {
      const k = clamp(p.drawT / ch.time, 0, 1), m = p.chargeMult(), step = Math.max(0, ch.steps.indexOf(m));
      if (B.shotAt) { B.shotAt = 0; el.classList.remove('shot', 'gone'); }
      if (step !== B.step) {
        el.classList.remove('s' + B.step, 'pump');
        el.classList.add('s' + step);
        this.el['bc-pct'].textContent = Math.round(m * 100) + '%';
        // (again from the start; a tick, higher at each step: audio.js chargeTick)
        if (B.step >= 0 && step > B.step) { void el.offsetWidth; el.classList.add('pump'); Sfx.chargeTick(step); }
        B.step = step;
      }
      const w = Math.round(k * 100) + '%';
      if (w !== B.w) { B.w = w; this.el['bc-fill'].style.width = w; }
      const top = step === ch.steps.length - 1, inner = el.firstElementChild;
      // (at 200% the number and the bar shake together, hard: their note, "should shake more bigger")
      if (top && now >= B.shakeAt) {
        B.shakeAt = now + 33;
        inner.style.translate = (Math.random() * 12 - 6).toFixed(1) + 'px ' + (Math.random() * 8 - 4).toFixed(1) + 'px';
        inner.style.rotate = (Math.random() * 7 - 3.5).toFixed(1) + 'deg';
      } else if (!top && inner.style.translate) { inner.style.translate = ''; inner.style.rotate = ''; }
      if (B.hidden !== false) { B.hidden = false; el.classList.remove('hidden', 'gone'); }
      return;
    }
    // (just shot: it stays only while its number pumps, then fades away. Their note, 2026-12-14: "after shoot the UI
    // cant stay this too long at the middle of the screen"; it had stayed 1.1 s)
    if (B.shotAt && now - B.shotAt < 560 && p.alive && (G.cam.mode === 'fp' || PlayerCtl.tpFight)) {
      if (now - B.shotAt > 380 && !el.classList.contains('gone')) el.classList.add('gone');
      return;
    }
    if (B.hidden !== true) {
      B.hidden = true; B.shotAt = 0; B.step = -1; B.w = null;
      el.classList.add('hidden'); el.classList.remove('shot', 'gone', 'pump', 's0', 's1', 's2', 's3');
      el.firstElementChild.style.translate = ''; el.firstElementChild.style.rotate = '';
    }
  },
  /** the Bow let go with a charge (character.js fireProj): its step stays a moment, a pump and a white edge */
  bowShot() {
    const el = this.el.bowchg, B = this.bc;
    if (!B || B.hidden) return;
    B.shotAt = performance.now();
    el.firstElementChild.style.translate = ''; el.firstElementChild.style.rotate = '';
    el.classList.remove('pump', 'shot', 'gone');
    void el.offsetWidth;
    el.classList.add('shot');
  },

  // ------------------------------------------------------------ places
  setHud(mode) {
    this.hudMode = mode;            // 'lobby' (no combat HUD) | 'combat'
    this.last.hud = null;
  },
  /** the match-only bits go (at once: the curtain is over them) */
  clearMatchHud() {
    this.roundBox(null, null, null, true);
    this.matchPoint(false, true);
    this.killerCard(null, null, true);
    this.swapBtn(false);
    for (const d of this.dd || []) d.el.remove();
    this.dd = [];
    this.hurtT = 0; this.el.hurt.style.opacity = 0;
    this.last.scores = null;
    document.body.classList.remove('in-match');
    FFA.clearHud();
  },
  enterLobby() {
    this.setHud('lobby');
    this.clearMatchHud();
    this.el.score.classList.add('hidden');
    this.el.pill.classList.add('hidden'); this.last.pill = null;
    this.el.killfeed.innerHTML = '';
    document.body.classList.remove('in-range');
    this.el.spec.classList.add('hidden');
    this.el.lockhint.classList.add('hidden');
    $('m-leave').classList.add('hidden');
    FX.hidePredict();
    // (the hotbar of what you hold here: an admin's spawned weapons come back with them (lobby.js). It had kept the
    // range's or the match's slots, the ammo box moved over by them onto the lobby's buttons: their picture, 2026-12-14)
    this.renderHotbar();
    this.onWeaponChanged();
  },
  enterRange() {
    this.setHud('combat');
    this.clearMatchHud();
    document.body.classList.add('in-range');      // key strip shows Leave / Change Weapons
    this.el.score.classList.add('hidden');
    $('m-leave').textContent = 'BACK TO LOBBY';
    $('m-leave').classList.remove('hidden');
    this.prompt(null);
    this.renderHotbar();
    this.onWeaponChanged();
  },
  enterMatch(m) {
    this.setHud('combat');
    this.clearMatchHud();
    document.body.classList.add('in-match');
    document.body.classList.remove('in-range');
    this.el.score.classList.remove('hidden');
    this.el.killfeed.innerHTML = '';
    $('m-leave').textContent = 'LEAVE MATCH';
    $('m-leave').classList.remove('hidden');
    this.prompt(null);
    this.renderHotbar();
    this.onWeaponChanged();
    this.updateScore(m);
  },
  /** watching someone's match from the lobby (spectate.js): the match bar and the kill feed, none of
      your own health, ammo or hotbar */
  enterSpec(m) {
    this.setHud('spec');
    this.clearMatchHud();
    document.body.classList.add('in-match');
    document.body.classList.remove('in-range');
    this.el.score.classList.remove('hidden');
    this.el.killfeed.innerHTML = '';
    $('m-leave').textContent = 'STOP SPECTATING';
    $('m-leave').classList.remove('hidden');
    this.prompt(null);
    this.updateScore(m);
  },

  // ------------------------------------------------------------ weapon HUD
  renderHotbar() {
    const p = G.player;
    this.el.hotbar.innerHTML = p.loadout.map((id, i) => `<div class="slot" data-s="${i}"><img src="${Progress.wrapIcon(id, Progress.wearOf(id), 'hot') || this.icons[id]}" alt=""><span class="c"></span><span class="clip"><span class="cd"></span></span></div>`).join('');
    this.el.hotbar.querySelectorAll('.slot').forEach(s => s.onclick = () => G.player.choose(+s.dataset.s));
    if (typeof Mobile !== 'undefined') Mobile.placeSlots();         // (touch: a slot your Button Layout moved)
    // (the ammo box sits right beside the hotbar however many slots it has (their call, 2026-12-14, with a picture:
    // with an admin's one spawned weapon in the lobby it had stayed where four slots end): moved over by the slots
    // more or fewer than four. index.html --hbx)
    const xs = this.el.hotbar.querySelectorAll('.slot');
    let hbx = 0;
    if (xs.length && xs.length !== 4) hbx = (xs.length - 4) * ((parseFloat(getComputedStyle(xs[0]).width) || 86) + (parseFloat(getComputedStyle(this.el.hotbar).columnGap) || 8));
    document.body.style.setProperty('--hbx', hbx + 'px');
    this.last.slot = -1;
  },
  onWeaponChanged() {
    const p = G.player;
    if (!p) return;
    this.el.hotbar.querySelectorAll('.slot').forEach((s, i) => s.classList.toggle('on', i === p.slot && !p.unarmed));
    this.el.ammo.classList.toggle('bare', !!p.unarmed);          // (empty hands: no weapon's name or rounds)
    const ks = $('keystrip');
    // (its key hint goes while you hold it, or when there's none on your hotbar: an admin's, admin.js)
    ks.classList.toggle('on-melee', p.weapon.slot === 2 || p.slotOf(2) < 0);
    ks.classList.toggle('on-util', p.weapon.slot === 3 || p.slotOf(3) < 0);
    this.onAmmo();
  },
  /** like Rivals: the rounds in the gun big, that gun's reserve small beside them, the name
      under them; melee and utility show only their name (cooldowns are on the hotbar) */
  onAmmo() {
    const p = G.player;
    if (!p) return;
    const def = p.weapon, gun = !!def.mag;
    if (this.last.ammoGun !== gun) { this.last.ammoGun = gun; this.el.ammo.classList.toggle('melee', !gun); }
    if (gun) {
      // (an admin's Infinite Ammo: ∞ both; Infinite Ammo Reserve: ∞ the reserve. admin.js)
      const inf = !!AdminTools.get('ammo'), infR = inf || !!AdminTools.get('reserve');
      this.setText('ammo-cur', inf ? '∞' : p.ammo[def.id]);
      this.setText('ammo-max', infR ? '∞' : p.reserve[def.id] != null ? p.reserve[def.id] : def.reserve || 0);
      // (none left: that number red. Their ask, 2026-12-22: "the bullet count text when it hits zero the number text should show red")
      this.el['ammo-cur'].classList.toggle('out', this.last['ammo-cur'] === '0');
      this.el['ammo-max'].classList.toggle('out', this.last['ammo-max'] === '0');
    }
    this.setText('ammo-name', def.name);
    this.updateHotbarCounts();
  },
  wst(id) { const s = Settings.data.wstats; return s[id] || (s[id] = { k: 0, t: 0, lt: 0 }); },
  /** top-left weapon panel (range): the held weapon's eliminations and playtime (minutes in your
      loadout in matches), each against its contract's next step */
  updateWeaponStats(dt) {
    const p = G.player, id = p.loadout[p.slot];
    if (G.state === 'match' && !Net.ps && p.alive && !p.unarmed && WEAPON_DEFS[id]) {
      this.wst(id).t += dt;
      if ((this.wsSave = (this.wsSave || 0) + dt) > 15) { this.wsSave = 0; Settings.save(); }
    }
    // (the contracts' playtime: every weapon in your loadout, while you're alive in a match)
    if (G.state === 'match' && !Net.ps && p.alive) for (const lid of new Set(p.loadout.slice(0, p.baseN === undefined ? 4 : p.baseN))) {     // (not an admin's spawned ones)
      if (!WEAPON_DEFS[lid]) continue;
      const w = this.wst(lid), m0 = Math.floor((w.lt || 0) / 60);
      w.lt = (w.lt || 0) + dt;
      if (Math.floor(w.lt / 60) > m0) Progress.conTick(lid, 't');
    }
    const show = G.state === 'range' && !!this.last.hud && !!WEAPON_DEFS[id];
    if (this.last.ws !== show) { this.last.ws = show; $('wstat').classList.toggle('hidden', !show); }
    if (!show || ((this.wsT = (this.wsT || 0) - dt) > 0 && this.last.wsId === id)) return;
    this.wsT = 0.5; this.last.wsId = id;
    const w = this.wst(id);
    const se = Progress.conState(id, 'e'), st = Progress.conState(id, 't');
    const kg = se.done ? Progress.conGoal(id, 'e', CON_TRACKS.e.steps.length - 1) : se.goal, tg = (st.done ? Progress.conGoal(id, 't', CON_TRACKS.t.steps.length - 1) : st.goal) * 60;
    const fmt = s => { const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : `${m}m`; };
    if ($('ws-ic').getAttribute('src') !== this.icons[id]) $('ws-ic').src = this.icons[id];
    $('ws-name').textContent = WEAPON_DEFS[id].name;
    $('ws-k').textContent = w.k.toLocaleString(); $('ws-kg').textContent = '/ ' + kg.toLocaleString();
    $('ws-t').textContent = fmt(w.lt || 0); $('ws-tg').textContent = '/ ' + fmt(tg);
    $('ws-kb').style.width = Math.min(100, w.k / kg * 100) + '%';
    $('ws-tb').style.width = Math.min(100, (w.lt || 0) / tg * 100) + '%';
  },
  /** speed lines: thin white streaks from the screen edges toward the middle, redrawn at
      random 20 times a second, stronger the faster you go */
  drawSpeedLines(k) {
    const c = $('speedlines');
    const w = View.w, h = View.h;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h);
    if (k <= 0) return;
    const cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.shadowColor = 'rgba(0,0,0,.5)';      // a soft dark edge, so white streaks still show on a bright map
    g.shadowBlur = 4;
    for (let i = 0, n = Math.round(14 + 26 * k); i < n; i++) {
      const a = Math.random() * Math.PI * 2, r0 = R * (0.56 + Math.random() * 0.24 - k * 0.12);
      const dx = Math.cos(a), dy = Math.sin(a);
      g.globalAlpha = (0.3 + Math.random() * 0.5) * k;
      g.lineWidth = 1.2 + Math.random() * 2.4;
      g.beginPath(); g.moveTo(cx + dx * r0, cy + dy * r0); g.lineTo(cx + dx * R * 1.02, cy + dy * R * 1.02); g.stroke();
    }
    g.globalAlpha = 1;
  },
  updateHotbarCounts() {
    const p = G.player;
    this.el.hotbar.querySelectorAll('.slot').forEach((s, i) => {
      const d = WEAPON_DEFS[p.loadout[i]];
      if (!d) return;
      const c = s.querySelector('.c'), cd = s.querySelector('.cd'), inf = !!AdminTools.get('ammo');
      const k = p.slotStock(i);         // (this slot's own: copies of one weapon each have their own. character.js dups)
      let txt = '', cdTxt = '', cdFrac = 0, html = '';
      if (d.throwable && inf) txt = '∞';
      else if (d.throwable && G.state !== 'range') {
        if (d.recharge) { const t = k.cd || 0; if (t > 0) { cdTxt = Math.ceil(t) + ''; cdFrac = t / d.recharge; } }
        else txt = 'x' + (k.n || 0);
      }
      // (touch, Show Weapon Ammo: a gun's rounds and its reserve in its slot, as their Rivals video's)
      if (!txt && d.mag && Input.scheme === 'touch' && Settings.data.touchAmmo !== false && k.ammo != null)
        html = inf ? '∞<small>∞</small>' : `${k.ammo}<small>${AdminTools.get('reserve') ? '∞' : k.reserve != null ? k.reserve : d.reserve || 0}</small>`;
      if (html) { if (c._h !== html) { c._h = html; c.innerHTML = html; } }
      else { if (c._h) c._h = ''; if (c.textContent !== txt) c.textContent = txt; }
      if (cd.textContent !== cdTxt) cd.textContent = cdTxt;
      const h = Math.round(cdFrac * 100) + '%';
      if (cd.style.height !== h) cd.style.height = h;
      s.classList.toggle('empty', !!d.throwable && !p.utilReady(d.id));
    });
  },
  flashSlot(i) {
    const s = this.el.hotbar.querySelectorAll('.slot')[i];
    if (!s) return;
    s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny');
  },
  setText(id, v) { const s = String(v); if (this.last[id] !== s) { this.el[id].textContent = s; this.last[id] = s; } },
  crosshairKick(px) { this.spread = Math.min(26, this.spread + px); },
  hitmarker(head, kill) {
    if (Settings.data.hmOn === false) return;       // (Settings, Crosshair, Hit Marker: its look is applyLook's)
    const h = this.el.hitmarker;
    h.className = kill ? 'kill' : (head ? 'head' : '');
    h.style.opacity = 1;
    this.hmT = kill ? 0.3 : 0.14;
  },
  /** you were hit: the screen's edge flashes red (harder for a bigger hit) and an arc round the
      crosshair points at whoever did it */
  hurt(amount, by) {
    this.hurtT = Math.min(0.75, 0.3 + amount / 110);
    if (by && by !== G.player && by.pos) this.dmgFrom(by);
  },
  dmgFrom(a) {
    this.dd = this.dd || [];
    let d = this.dd.find(x => x.a === a);
    if (!d) {
      const el = document.createElement('div');
      el.className = 'dd'; el.innerHTML = DMG_ARC_SVG;
      this.el.dmgdir.appendChild(el);
      d = { a, el, t: 0, x: 0, z: 0 };
      this.dd.push(d);
    }
    d.t = 1.6; d.x = a.pos.x; d.z = a.pos.z;
    this.updateDmgDir(0);
  },
  /** each arc turns as you do (it follows them while they're alive) and fades over its last half second */
  updateDmgDir(dt) {
    if (!this.dd || !this.dd.length) return;
    const p = G.player, yaw = G.cam.yaw;
    for (let i = this.dd.length - 1; i >= 0; i--) {
      const d = this.dd[i];
      d.t -= dt;
      if (d.t <= 0 || !p.alive || G.state !== 'match') { d.el.remove(); this.dd.splice(i, 1); continue; }
      if (d.a.alive && !d.a.netHidden) { d.x = d.a.pos.x; d.z = d.a.pos.z; }
      const dx = d.x - p.pos.x, dz = d.z - p.pos.z;
      // the camera looks along (-sin yaw, -cos yaw); its right is (cos yaw, -sin yaw)
      const ang = Math.atan2(Math.cos(yaw) * dx - Math.sin(yaw) * dz, -Math.sin(yaw) * dx - Math.cos(yaw) * dz);
      d.el.style.transform = `rotate(${ang.toFixed(3)}rad)`;
      d.el.style.opacity = Math.min(1, d.t / 0.5).toFixed(2);
    }
  },
  /** a flashbang: all white for t s, then it clears over FLASH_FADE */
  flashbang(t) { this.flashT = Math.max(this.flashT, t + FLASH_FADE); },
  toast(text) {
    if (typeof Studio !== 'undefined' && Studio.on && !Studio.testing) { StudioUI.note(text); return; }      // (the Studio hides the HUD: its own)
    const t = this.el.toast;
    t.textContent = text;
    t.classList.remove('go'); void t.offsetWidth; t.classList.add('go');
  },
  prompt(html) {
    if (html === this.promptHtml) return;
    this.promptHtml = html;
    this.el.prompt.classList.toggle('hidden', !html);
    if (html) this.el.prompt.innerHTML = html;
  },
  banner(t, s, cls) {
    const b = this.el.banner;
    this.el['banner-t'].textContent = t;
    this.el['banner-s'].textContent = s || '';
    b.className = cls || '';
    void b.offsetWidth;
    b.classList.add('anim');
  },
  phasePill(text) {
    if (this.last.pill === text) return;
    this.last.pill = text;
    this.el.pill.classList.toggle('hidden', !text);
    if (text) this.el.pill.textContent = text;
  },
  /** the box under the match bar (their video): top line small, `big` big; cls 'won' green, 'lost'
      pink, none dark. It pops in with a white flash; null takes it away (now: at once) */
  roundBox(top, big, cls, now) {
    const el = this.el.roundbox;
    clearTimeout(this.rbT);
    if (big === null || big === undefined) {
      if (now) { el.className = 'hidden'; return; }
      if (!el.classList.contains('hidden') && !el.classList.contains('out')) {
        el.classList.add('out');
        this.rbT = setTimeout(() => el.classList.add('hidden'), 200);
      }
      return;
    }
    el.querySelector('.t').textContent = top || '';
    el.querySelector('.b').textContent = big;
    el.className = cls || '';
    void el.offsetWidth;
    el.classList.add('in');
  },
  /** MATCH POINT opens out under the round box */
  matchPoint(on, now) {
    const el = this.el.mpoint;
    clearTimeout(this.mpT);
    if (on) { el.className = ''; void el.offsetWidth; el.classList.add('in'); return; }
    if (now) { el.className = 'hidden'; return; }
    if (!el.classList.contains('hidden') && !el.classList.contains('out')) {
      el.classList.add('out');
      this.mpT = setTimeout(() => el.classList.add('hidden'), 260);
    }
  },
  /** the fight starts: the clock gives a little pulse */
  clockGo() {
    const m = this.scTime && this.scTime.parentElement;
    if (m) { m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); }
  },
  /** dead: who got you, bottom right (their video's card, our look): their picture with their
      health under it (it keeps up), their name, "eliminated you with <weapon>" and the weapon.
      It slides in a moment after you go down, and back out once you're up again */
  killerCard(k, wid, now) {
    const el = this.el.killer;
    clearTimeout(this.kcT);
    if (!k) {
      this.kcA = null;
      if (now) { el.className = 'hidden'; return; }
      if (!el.classList.contains('hidden') && !el.classList.contains('out')) {
        el.classList.add('out');
        this.kcT = setTimeout(() => el.classList.add('hidden'), 260);
      }
      return;
    }
    const def = WEAPON_DEFS[wid];
    el.innerHTML = `<div class="kc"><div class="kc-av"><img src="${this.headshot(k)}" alt=""><i class="hp"><b></b></i></div>`
      + `<div><div class="kc-n">${escapeHtml(k.name)}</div><div class="kc-w">eliminated you${def ? ` with <b>${escapeHtml(def.name)}</b>` : ''}</div></div>`
      + (def ? `<img class="kc-gun" src="${this.icons[wid]}" alt="">` : '') + '</div>';
    el.className = '';
    void el.offsetWidth;
    el.classList.add('in');
    this.kcA = k; this.kcBar = el.querySelector('.hp b'); this.kcW = -1;
  },
  /** "Switch Weapons [M]" while you can change them: blue, in the middle, as the FFA server's when you're just back up
      behind your shield (their picture, 2026-12-14); a match's between rounds the same (their ask, 2026-12-16) */
  swapBtn(on, kind) {
    const k = on ? kind || 'm' : '';
    if (this.last.swap === k) return;
    this.last.swap = k;
    this.el.swap.classList.toggle('hidden', !on);
    this.el.swap.classList.toggle('ffa', on);
  },
  /** a Heal pack or an Ammo pack picked up (drops.js): the screen's edge flashes its colour, a word over your health */
  pickFx(kind, word, col) {
    const f = $('pickfx'), w = $('pickword');
    f.className = ''; void f.offsetWidth; f.className = kind;
    w.textContent = word; w.style.color = col; w.className = ''; void w.offsetWidth; w.className = 'go';
  },
  healFx(n) { this.pickFx('heal', '+' + Math.max(0, n | 0) + ' \u2665', 'rgb(130,255,165)'); },
  ammoFx() { this.pickFx('ammo', 'Ammo refilled', 'rgb(255,215,110)'); },
  /** on a queue pad (Lobby.vsInfo; null hides it): both sides' pictures at the bottom, "…" for a
      place nobody has taken yet, and the 3-2-1 over them (or "waiting for players") */
  vsBar(info) {
    const el = this.el.vsbar;
    if (!info) { if (this.last.vs !== null) { this.last.vs = null; this.last.vsCount = null; this.last.vsU = null; el.classList.add('hidden'); } return; }
    const key = info.ffa + JSON.stringify(info.sides.map(s => s.map(p => p ? p.name + JSON.stringify(p.colors || {}) + (p.bd ? p.bd.lv + '/' + p.bd.sk : '') : 0)));
    if (key !== this.last.vs) {
      if (this.last.vs === null || this.last.vs === undefined) el.classList.remove('hidden');
      this.last.vs = key;
      // (each picture: their level and win streak, as on the match bar)
      const slot = p => p ? `<div class="vs-slot"><img src="${this.headshot(p)}" alt="" title="${escapeHtml(p.name)}">${p.bd ? Progress.badgeHtml(p.bd.lv, p.bd.sk) : ''}</div>` : '<div class="vs-slot open"><i></i><i></i><i></i></div>';
      const side = s => `<div class="vs-side">${s.map(slot).join('')}</div>`;
      this.el['vs-row'].innerHTML = info.sides.map(side).join('<div class="vs-mid">VS</div>');      // (two sides, or three)
    }
    // unfair teams (their ask, 2026-12-09, Rivals' Image #14): "Unfair Teams" over a big READY for
    // the short side (CANCEL once you've said it); the full side sees how many have
    const uf = info.unfair, ukey = uf ? [uf.mine, uf.ready, uf.n, uf.of].join() : '';
    if (ukey !== this.last.vsU) {
      this.last.vsU = ukey;
      $('vs-unfair').classList.toggle('hidden', !uf);
      if (uf) {
        const b = $('vs-ready');
        if (!b.onclick) b.onclick = () => Lobby.toggleReady();
        b.classList.toggle('hidden', !uf.mine);
        b.classList.toggle('on', uf.ready);
        b.textContent = uf.ready ? 'CANCEL' : 'READY';
        $('vs-unfair-s').textContent = uf.mine
          ? (uf.ready ? `${uf.n}/${uf.of} READY on your side` : 'Your side is short. Start anyway?' + (uf.of > 1 ? ` (${uf.n}/${uf.of} READY)` : ''))
          : `Their side is short: starts when they're all READY (${uf.n}/${uf.of})`;
      }
    }
    const c = info.count ? String(info.count) : uf ? '' : 'waiting for players';
    if (c !== this.last.vsCount) {
      this.last.vsCount = c;
      const ce = this.el['vs-count'];
      ce.textContent = c;
      ce.classList.toggle('wait', !info.count);
      ce.classList.remove('tick');
      if (info.count) { void ce.offsetWidth; ce.classList.add('tick'); }
    }
  },

  // ------------------------------------------------------------ score + feed
  teamColor(a) { return TEAMS[a.team] ? TEAMS[a.team].ui : (a.colors && a.colors.shirt) || '#fff'; },
  /** the match bar on top (Rivals' layout, your colours): a card per side with everyone's
      picture (their health bar over it, their level on its corner; grey with a white skull once
      they're out) and the side's score, and the round timer between (red with tenths in the last
      10 s). In a match the level is here, not on the name tags (their ask, 2026-12-09) */
  updateScore(m) {
    if (G.state !== 'match' && G.state !== 'spec') return;
    const mine = G.state === 'spec' ? Spec.team : G.player.team;     // (watching a match: the side of the one you watch)
    if (Combat.ffa && FFA.on && G.state === 'match') { this.ffaBar(m, mine); return; }
    this.el.score.classList.remove('ffa-srv');
    // (FFA: everyone still in it by their points, the leader first: the bar is its standings)
    const order = Combat.ffa ? m.teams.filter(t => G.agents.some(a => a.team === t)).sort((a, b) => (m.scores[b] | 0) - (m.scores[a] | 0))
      : [mine].concat(m.teams.filter(t => t !== mine));       // (yours first; three sides: both the others after the clock)
    // (a health bar over your own side's pictures only: the other side's health isn't yours to see (their
    // picture, 2026-12-14). FFA: only yours. Watching: the side of the one you watch)
    const cards = order.map((t, i) => {
      const av = `<div class="sc-av">${G.agents.filter(a => a.team === t).map(a =>
        `<div class="sc-m${a.alive ? '' : ' out'}" data-id="${a.id}" title="${escapeHtml(a.name)}">${t === mine ? '<i class="hp"><b></b></i>' : ''}<img src="${this.headshot(a)}" alt="">`
        + `<svg class="sk" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${SKULL_PATH}"/></svg>${Progress.badgeHtml(Progress.badgeOf(a).lv, 0)}`
        + `<i class="dvb">${socSvg(this.devOf(a), 'dv')}</i></div>`).join('')}</div>`;
      // a score that just went up pops
      const up = this.last.scores && m.scores[t] > (this.last.scores[t] || 0);
      const num = `<div class="sc-num${up ? ' bump' : ''}">${m.scores[t]}</div>`;
      // (three sides: each of the two others with a stripe of its own colour along the top, to tell them apart)
      const three = !Combat.ffa && order.length > 2 && TEAMS[t];
      return `<div class="sc-card ${t === mine ? 'me' : 'foe'}${three ? ' t3' : ''}"${three ? ` style="--tc:${TEAMS[t].ui}"` : ''}>${i === 0 || Combat.ffa ? av + num : num + av}</div>`;
    });
    this.last.scores = Object.assign({}, m.scores);
    const mid = `<div class="sc-mid"><svg viewBox="0 0 24 24"><path d="${HOURGLASS_PATH}"/></svg><span id="sc-time"></span></div>`;
    this.el.score.innerHTML = Combat.ffa ? cards.join('') + mid : cards[0] + mid + cards.slice(1).join('');
    this.scMembers = [...this.el.score.querySelectorAll('.sc-m')].map(el =>
      ({ a: G.agents.find(x => x.id === +el.dataset.id), el, bar: el.querySelector('b'), w: -1, alive: null })).filter(s => s.a);
    this.scTime = $('sc-time');
    this.last.scTime = null; this.last.scLow = null;
  },
  /** the FFA server's top bar (their pictures, 2026-12-14): the clock in its box on top, under it everyone in the match
      by points, #1 first: their rank, their picture (yours with your health over it; grey with the white skull while
      they're down, as a match's: their ask, 2026-12-15), their points, big. Nine at the most (you in the ninth place
      if you're further down) */
  ffaBar(m, mine) {
    const order = m.teams.filter(t => G.agents.some(a => a.team === t)).sort((a, b) => (m.scores[b] | 0) - (m.scores[a] | 0));
    const shown = order.slice(0, 9);
    if (mine && order.indexOf(mine) > 8) shown[8] = mine;
    const cols = shown.map(t => {
      const a = G.agents.find(x => x.team === t), up = this.last.scores && (m.scores[t] | 0) > (this.last.scores[t] | 0);
      return `<div class="sc-rk${t === mine ? ' me' : ''}"><div class="sc-rn">#${order.indexOf(t) + 1}</div>`
        + `<div class="sc-m${a.alive ? '' : ' out'}" data-id="${a.id}" title="${escapeHtml(a.name)}">${t === mine ? '<i class="hp"><b></b></i>' : ''}<img src="${this.headshot(a)}" alt="">`
        + `<svg class="sk" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${SKULL_PATH}"/></svg></div>`
        + `<div class="sc-num${up ? ' bump' : ''}">${m.scores[t] | 0}</div></div>`;
    });
    this.last.scores = Object.assign({}, m.scores);
    this.el.score.classList.add('ffa-srv');
    this.el.score.innerHTML = `<div class="sc-mid"><svg viewBox="0 0 24 24"><path d="${HOURGLASS_PATH}"/></svg><span id="sc-time"></span></div><div class="sc-rks">${cols.join('')}</div>`;
    this.scMembers = [...this.el.score.querySelectorAll('.sc-m')].map(el =>
      ({ a: G.agents.find(x => x.id === +el.dataset.id), el, bar: el.querySelector('b'), w: -1, alive: null })).filter(s => s.a);
    this.scTime = $('sc-time');
    this.last.scTime = null; this.last.scLow = null;
  },
  /** what someone plays on ('pc' | 'phone' | 'pad': a tablet): yours, theirs online (their game says: net.js), a bot's
      its own (Progress.botProfile) */
  devOf(a) {
    if (a.isPlayer) return NET_DEV;
    const p = a.netId && Net.players && Net.players.get(a.netId);
    return p ? p.dev || 'pc' : a.dev || 'pc';
  },
  /** a picture of an agent's avatar, head and shoulders (its colours and face); cached per look */
  headshot(a) {
    const c = a.colors || {}, key = Avatar.key(c);
    this.heads = this.heads || {};
    if (this.heads[key]) return this.heads[key];
    if (!this.headScene) {
      const s = this.headScene = new THREE.Scene();
      s.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.0));
      const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(-1.5, 2, -3); s.add(d);
    }
    const rig = Assets.makeRig('r15', c);
    this.headScene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    const h = rig.joints.Head.getWorldPosition(new THREE.Vector3());   // the neck; the face is ~0.3 above
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    cam.position.set(h.x + 0.55, h.y + 0.42, h.z - 1.9);              // in front (faces look along -z), a little to the side
    cam.lookAt(h.x, h.y + 0.16, h.z);
    const url = this.renderToImage(this.headScene, cam, 128, 128, true);
    this.headScene.remove(rig.root);
    return (this.heads[key] = url);
  },
  fmtTime(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); },
  updateScoreTimer(m) {
    if (!this.scTime) return;
    // picking, the wait for the next round and the countdown show their own time (as in their
    // video: 0:15, then 4.9 ... 0.0); the round's last 10 s go red with tenths
    const pre = m.phase === 'countdown' || m.phase === 'pick' || (m.phase === 'roundEnd' && !m.matchWinner);
    const t = Math.max(0, pre ? m.phaseT : m.roundTime);
    const low = !pre && t <= 10;
    const s = (pre ? t < 10 : low) ? t.toFixed(1) : this.fmtTime(t);
    if (s !== this.last.scTime) { this.scTime.textContent = s; this.last.scTime = s; }
    if (low !== this.last.scLow) { this.last.scLow = low; this.scTime.parentElement.classList.toggle('low', low); }
    for (const s of this.scMembers || []) {
      const w = s.a.alive ? Math.round(s.a.hp / s.a.maxHp * 100) : 0;
      if (s.bar && w !== s.w) { s.w = w; s.bar.style.width = w + '%'; s.bar.classList.toggle('low', w <= 25); }
      if (s.alive !== s.a.alive) { s.alive = s.a.alive; s.el.classList.toggle('out', !s.alive); }
    }
  },
  /** top right (their video): a pill in the killer's side's colour (green yours, pink theirs; FFA:
      green is you): name, the weapon, a skull (red in a white ring for a headshot or a backstab),
      name. Outlined white when it's about you. Slides in, fades out after a while */
  killfeed(k, v, wid, head, tag) {
    // (watching a match: as the one you watch sees it)
    const me = G.state === 'spec' ? Spec.target || { team: Spec.team } : G.player, by = k && k !== v ? k : null, who = by || v;
    const ally = Combat.ffa ? who === me : who.team === me.team;
    const row = document.createElement('div');
    row.className = 'kf ' + (ally ? 'ally' : 'enemy') + (by === me || v === me ? ' you' : '');
    const gun = WEAPON_DEFS[wid] ? `<img class="g" src="${this.icons[wid]}" alt="">` : '';
    const crit = head || tag === 'backstab' || tag === 'direct';      // (direct: an RPG rocket right on them)
    row.innerHTML = (by ? `<span class="n">${escapeHtml(by.name)}</span>` : '') + gun
      + `<svg class="sk${crit ? ' crit' : ''}" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${SKULL_PATH}"/></svg><span class="n">${escapeHtml(v.name)}</span>`;
    this.el.killfeed.prepend(row);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.lastChild.remove();
    setTimeout(() => { row.classList.add('gone'); setTimeout(() => row.remove(), 300); }, 5500);
  },
  onPlayerDied(killer, wid) { if (killer && killer !== G.player) this.killerCard(killer, wid); },
  /** the SPECTATING bar: out of a match round (dead), or watching someone's match from the lobby
      (spectate.js) */
  /** the spectate bar's arrow clicked since last asked: -1 previous, 1 next, 0 none */
  takeSpecTap() { const t = this.specTap | 0; this.specTap = 0; return t; },
  spectating(a) {
    const lobby = !!a && G.state === 'lobby' && PlayerCtl.watchA === a, watch = !!a && G.state === 'spec';
    // (the FFA server's match has its own: Join and Quit while you watch it, Respawn while you're down: ffa.js)
    const ffaOwn = G.state === 'match' && Combat.ffa && FFA.on;
    const show = lobby || watch || (!!a && G.state === 'match' && !G.player.alive && Match.phase !== 'results' && !ffaOwn);
    this.el.spec.classList.toggle('hidden', !show);
    this.el.prompt.classList.toggle('over-spec', show);      // the two share the bottom-centre spot
    if (show) this.setText('spec-who', a.name);
    if (show) this.setText('spec-keys', lobby ? 'Move or Esc to stop' : watch ? 'Click / E next · Q previous · Esc back to the lobby' : 'Click / E next · Q previous');
  },

  // ------------------------------------------------------------ results
  /** match over (their video's end screen, our look): VICTORY / DEFEAT with who won, your stat card
      (its numbers run up), Play Again / Back to lobby; the world shows behind (match.js points the
      camera at the winner). Everything comes in in turn (CSS) */
  showResults(m, won) {
    const el = this.el.results, p = G.player;
    G.uiOpen = 'results';
    this.el.score.classList.add('hidden');          // (the end screen has the score)
    el.className = won ? 'won' : 'lost';
    void el.offsetWidth;
    el.classList.add('in');
    this.el['r-title'].textContent = won ? 'VICTORY' : 'DEFEAT';
    const winners = G.agents.filter(a => a.team === m.matchWinner).map(a => a.name);
    this.el['r-sub'].textContent = !winners.length ? '' : Combat.ffa ? winners[0] + ' wins the match' : winners.join(' · ');
    this.el['r-score'].textContent = Combat.ffa ? this.ffaLine(m) : this.scoreLineFor(m);
    const stat = (n, l) => `<div class="rc-b"><b data-n="${n}">0</b><span>${l}</span></div>`;
    const row = (l, n) => `<div class="rc-r"><span>${l}</span><b data-n="${n}">0</b></div>`;
    this.el['r-card'].innerHTML = `<div class="rc-h"><img src="${this.headshot(p)}" alt=""><div><div class="rc-n">${escapeHtml(p.name)}</div>`
      + `<div class="rc-s">${escapeHtml([m.mode ? m.mode.label : '', m.map ? m.map.name : ''].filter(Boolean).join(' • '))}</div></div></div>`
      + `<div class="rc-bs">${stat(p.kills, 'Eliminations')}${stat(p.deaths, 'Deaths')}${stat(p.assists || 0, 'Assists')}</div>`
      + row('Damage Dealt', Math.round(p.damage)) + row('Damage Taken', Math.round(p.taken || 0))
      + this.xpHtml(m.reward);
    this.xpBar(m.reward);
    const nums = [...this.el['r-card'].querySelectorAll('b[data-n]')], t0 = performance.now() + 450;
    const tick = now => {
      const k = clamp((now - t0) / 700, 0, 1), e = 1 - Math.pow(1 - k, 3);
      for (const b of nums) b.textContent = Math.round(+b.dataset.n * e);
      if (k < 1 && G.uiOpen === 'results') requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
  /** the end screen's XP: what it was for, your level bar filling (past the end and round again on a level up) */
  xpHtml(rw) {
    if (!rw) return Net.ps ? '<div class="rc-xp"><div class="xl">Private server: this match doesn\'t count toward your stats, level, tasks or contracts.</div></div>' : '';
    const up = rw.to.lv > rw.from.lv;
    return `<div class="rc-xp"><div class="xh"><span>Level ${rw.from.lv}${up ? ' → ' + rw.to.lv : ''}</span><b>+${rw.xp} XP</b></div><div class="xb"><i></i></div>`
      + `<div class="xl">${rw.parts.map(x => escapeHtml(x[0]) + ' +' + x[1]).join(' · ')}${rw.streak >= 2 ? ' · win streak ' + rw.streak : ''}</div></div>`;
  },
  xpBar(rw) {
    const bar = rw && this.el['r-card'].querySelector('.xb i');
    if (!bar) return;
    const a = rw.from.into / rw.from.need * 100, b = rw.to.into / rw.to.need * 100, up = rw.to.lv > rw.from.lv;
    bar.style.width = a + '%';
    bar.animate(up ? [{ width: a + '%' }, { width: '100%', offset: 0.55 }, { width: '0%', offset: 0.551 }, { width: b + '%' }] : [{ width: a + '%' }, { width: b + '%' }],
      { duration: up ? 1300 : 900, delay: 750, easing: 'cubic-bezier(0.61, 1, 0.88, 1)', fill: 'forwards' });
  },
  /** "3 — 1" (yours first; three sides: "3 — 1 — 2") */
  scoreLineFor(m) { const me = G.player.team; return [me].concat(m.teams.filter(t => t !== me)).map(t => m.scores[t] | 0).join(' — '); },
  /** FFA's end screen: your place and your points ("2nd of 5 · 14 points") */
  ffaLine(m) {
    const order = m.ffaOrder ? m.ffaOrder() : [], i = order.indexOf(G.player.team), pts = m.scores[G.player.team] | 0;
    const nth = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
    return (i >= 0 ? nth(i + 1) + ' of ' + order.length + ' · ' : '') + pts + ' point' + (pts === 1 ? '' : 's');
  },
  resultsTimer(t) { this.setText('r-t', Math.max(0, t)); },
  hideResults() { this.el.results.className = 'hidden'; if (G.uiOpen === 'results') G.uiOpen = null; },

  // ------------------------------------------------------------ map vote
  /** match.js has the rules. On top: the two sides' pictures with the clock between (as the match
      bar); under it a card for Random and each map. Each card carries the pictures of who voted for
      it, and its name its share of the votes ("Arena [50%]"); yours is outlined. */
  /** Opening (2026-12-08, as their video but smoother): the screen fades in, the bar drops in and the
      cards pop in one after another (CSS: #vote.in, each card's --i) */
  openVote(v, st) {
    const el = this.el.vote;
    clearTimeout(this.voteHideT);
    el.classList.remove('hidden', 'done', 'in');
    if (this.voteFly) { this.voteFly.remove(); this.voteFly = null; }
    // (each picture: their level bottom left, their device bottom right, as on the match bar)
    // (data-vk: whose it is, for the chat bubbles under it: bubbles.js)
    const pic = p => `<div class="sc-m" data-vk="${escapeHtml(String(p.key))}"><img src="${this.headshot(p)}" alt="" title="${escapeHtml(p.name)}">${Progress.badgeHtml(p.lv || 1, 0)}`
      + `<i class="dvb">${socSvg(p.dev || 'pc', 'dv')}</i></div>`;
    const side = s => v.people.filter(p => p.side === s).map(pic).join('');
    const mid = `<div class="sc-mid"><svg viewBox="0 0 24 24"><path d="${HOURGLASS_PATH}"/></svg><span id="vote-timer"></span></div>`;
    // (FFA: the clock alone up there, no one's pictures (their ask, 2026-12-15: "in FFA picking map just show the timer
    // above and dont show the other player on top of it"); a server's worth of them crowded it)
    this.el['vote-top'].innerHTML = st.ffa
      ? mid
      : `<div class="sc-card me"><div class="sc-av">${side(0)}</div><div class="sc-num">0</div></div>${mid}`
        // (three sides: a card for each of the others, its colour along the top, as on the match's bar)
        + (st.teams.length > 2 ? [1, 2] : [1]).map(s => { const t = st.teams.length > 2 && (v.people.find(p => p.side === s) || {}).team;
          const t3 = t && TEAMS[t] ? ` t3" style="--tc:${TEAMS[t].ui}` : '';
          return `<div class="sc-card foe${t3}"><div class="sc-num">0</div><div class="sc-av">${side(s)}</div></div>`; }).join('');
    this.voteTimer = $('vote-timer');
    this.el['vote-maps'].innerHTML = v.opts.map((m, i) => `<button class="mapcard${i ? '' : ' rnd'}" data-i="${i}" style="--i:${i}">`
      + (i ? `<img class="pic" src="${this.mapThumbs[m.id]}" alt="">` : `<span class="pic">${SHUFFLE_SVG}</span>`)
      + `<div class="who"></div><div class="info"><span class="nm">${m.name}</span></div></button>`).join('');
    this.voteCards = [...this.el['vote-maps'].querySelectorAll('.mapcard')].map(b => {
      b.onclick = () => Match.castVote(+b.dataset.i);
      b.onmouseenter = () => Sfx.play('hover', 0.35);
      return { b, who: b.querySelector('.who'), nm: b.querySelector('.nm'), key: null, mine: false };
    });
    void el.offsetWidth;
    el.classList.add('in');
    this.last.voteT = null;
    this.updateVote(v);
  },
  /** a quick white flash over an element (their buttons' flash: fades over 0.35 s); its ::after is
      the white layer */
  flashEl(el, from) {
    try { el.animate([{ opacity: from || 0.55 }, { opacity: 0 }], { duration: 350, easing: 'cubic-bezier(0.61, 1, 0.88, 1)', pseudoElement: '::after' }); } catch (e) { /* old browser: no flash */ }
  },
  /** who voted for what. A card you vote for flashes white and gets your colour; each voter's
      picture pops onto their card (only the new ones: the others stay put), and one that moved to
      another card shrinks away from the old one */
  updateVote(v) {
    const t = Math.max(0, v.t).toFixed(1);
    if (t !== this.last.voteT && this.voteTimer) {
      this.last.voteT = t; this.voteTimer.textContent = t;
      // its last 3 s in red (their ask, 2026-12-14: "laster few seconds make it red number"; the round's clock's red, .sc-mid.low)
      this.voteTimer.parentElement.classList.toggle('low', v.t <= 3);
    }
    const total = v.who.size, mine = v.who.get(v.me);
    this.voteCards.forEach((c, i) => {
      const ppl = v.people.filter(p => v.who.get(p.key) === i);
      const key = ppl.map(p => p.key).join() + '|' + total + '|' + (mine === i);
      if (key === c.key) return;
      c.key = key;
      if ((mine === i) !== c.mine) {
        c.mine = mine === i;
        c.b.classList.toggle('mine', c.mine);
        if (c.mine) this.flashEl(c.b);
      }
      const want = new Set(ppl.map(p => String(p.key))), have = new Set();
      for (const im of [...c.who.children]) {
        if (im.classList.contains('out')) continue;
        if (want.has(im.dataset.k)) have.add(im.dataset.k);
        else { im.classList.add('out'); setTimeout(() => im.remove(), 170); }
      }
      for (const p of ppl) {
        if (have.has(String(p.key))) continue;
        const im = document.createElement('img');
        im.src = this.headshot(p); im.alt = ''; im.title = p.name; im.dataset.k = p.key;
        c.who.appendChild(im);
      }
      c.nm.textContent = v.opts[i].name + (ppl.length ? ` [${Math.round(ppl.length / total * 100)}%]` : '');
    });
  },
  hideVote() {
    clearTimeout(this.voteHideT);
    this.el.vote.classList.add('hidden');
    this.el.vote.classList.remove('in', 'done');
    if (this.voteFly) { this.voteFly.remove(); this.voteFly = null; }
  },
  /** The vote is over (VOTE_REVEAL_MS, as their video's timing): the clock goes red at 0.0, the
      other cards fade away, and the winner (if Random won, the map it picked) flies to the middle,
      growing with a little overshoot; it flashes and a shine runs over it as it lands, waits
      (slowly drifting bigger), takes a small breath out and shrinks away. Match.endVote brings
      the curtain down over the end and starts the match under it. The flying card is a stand-in
      (the real one hides), on the page (#vote's blur would make "fixed" mean fixed to it) */
  closeVote(v, win, map) {
    const el = this.el.vote, c = this.voteCards[win] || this.voteCards[0], card = c.b;
    if (this.voteTimer) this.voteTimer.textContent = '0.0';
    const r = card.getBoundingClientRect(), z = this.scale;      // (screen pixels; the page is zoomed by z)
    el.classList.add('done');
    card.classList.add('win');
    const fly = this.voteFly = document.createElement('div');
    fly.className = 'vfly';
    fly.innerHTML = `<div class="mapcard"><img class="pic" src="${this.mapThumbs[map.id]}" alt=""><div class="info"><span class="nm">${escapeHtml(map.name)}</span></div></div>`;
    Object.assign(fly.style, { left: r.left / z + 'px', top: r.top / z + 'px', width: r.width / z + 'px', height: r.height / z + 'px' });
    document.body.appendChild(fly);
    const inner = fly.firstChild, T = VOTE_REVEAL_MS;
    const dx = (innerWidth / 2 - (r.left + r.width / 2)) / z, dy = (innerHeight / 2 - (r.top + r.height / 2)) / z;
    const s = clamp(innerWidth * 0.3 / r.width, 0.8, 1.9);
    fly.animate([{ transform: 'translate(0px, 0px)' }, { transform: `translate(${dx}px, ${dy}px)` }],
      { duration: 400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
    inner.animate([
      { transform: 'scale(1)', easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      { transform: `scale(${s})`, offset: 0.24, easing: 'linear' },
      { transform: `scale(${s * 1.04})`, offset: 0.7, easing: 'cubic-bezier(0.61, 1, 0.88, 1)' },
      { transform: `scale(${s * 1.1})`, opacity: 1, offset: 0.76, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)' },
      { transform: 'scale(0)', opacity: 0, offset: 0.9 },
      { transform: 'scale(0)', opacity: 0 }
    ], { duration: T, fill: 'forwards' });
    setTimeout(() => {
      if (this.voteFly !== fly) return;
      this.flashEl(inner, 0.7);
      fly.classList.add('shine');
      Sfx.play('go', 0.6);
    }, 360);
    Sfx.play('click', 0.6);
    this.voteHideT = setTimeout(() => { if (this.voteFly === fly) this.hideVote(); }, T + 800);     // (in case nothing else does)
  },

  // ------------------------------------------------------------ curtain
  CURTAIN_MS: 220,
  /** a dark screen between places (their video's "teleporting" screen, our look): it fades in, fn
      runs under it (loading a map freezes a frame or two, unseen), then it fades away. Its dots
      only show if it stays a while */
  curtain(fn) {
    const c = this.el.curtain;
    clearTimeout(c._t);
    c.classList.remove('hidden', 'snap');
    void c.offsetWidth;
    c.classList.add('on');
    c._t = setTimeout(() => { try { fn(); } finally { this.uncover(); } }, this.CURTAIN_MS);
  },
  /** the same, dark at once (for a change that happens right now: leaving a match, the range) */
  cover() {
    const c = this.el.curtain;
    clearTimeout(c._t);
    c.classList.remove('hidden');
    c.classList.add('snap', 'on');
    void c.offsetWidth;
    c.classList.remove('snap');
    this.uncover();
  },
  /** lift it once the new place has drawn a couple of frames */
  uncover() {
    const c = this.el.curtain;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      c.classList.remove('on');
      clearTimeout(c._t);
      c._t = setTimeout(() => { if (!c.classList.contains('on')) c.classList.add('hidden'); }, 400);
    }));
  },

  // ------------------------------------------------------------ weapon picker
  /** opts.mode: 'range' / 'match' = fresh pick (fills slot by slot, closes itself when all four
      are chosen); 'repick' / 'rangeChange' = change freely, close with opts.key or Esc */
  openPicker(opts) {
    this.picker = Object.assign({ slot: 0 }, opts);
    // every pick starts by clearing the current weapons: the four slots open empty and fill
    // one after another; it closes itself once all four are chosen. Changing mid-range or
    // between rounds can also be closed early (unpicked slots keep their weapon).
    this.picker.fresh = true;
    this.picker.closable = opts.mode === 'rangeChange' || opts.mode === 'repick' || !!opts.live;      // (live: in the fight, as pickerLive's)
    // the range lends every weapon to try and keeps its own four (their ask, 2026-12-08); a match
    // shows only the weapons you've unlocked
    this.picker.range = opts.mode === 'range' || opts.mode === 'rangeChange';
    this.picker.filled = [false, false, false, false];
    G.uiOpen = 'picker';
    Input.unlock();
    this.pickBare(true);
    // a match's first pick is headed with the map, as in their video ("Map: Arena")
    const titles = { range: 'SHOOTING RANGE', rangeChange: 'SHOOTING RANGE', match: 'Map: ' + (Match.map ? Match.map.name : ''), repick: 'CHANGE WEAPONS' };
    const keyName = Binds.label(opts.key === 'Act:weapons' ? 'weapons' : 'swap');      // (yours: Hotkeys, binds.js)
    const by = Input.scheme === 'touch' ? this.pickOut() : `${keyName} or ${this.pickOut()}`;
    const subs = {
      range: `Pick a weapon for each slot. In the range: ${Binds.label('weapons')} = change weapons, ${Binds.label('leave')} = back to the lobby.`,
      match: '',
      rangeChange: `Weapons cleared: pick one for each slot. ${by} closes (unpicked slots keep theirs).`,
      repick: `Weapons cleared: pick one for each slot (used when the round starts). ${by} closes.`
    };
    this.el['pk-title'].textContent = titles[opts.mode] || 'WEAPONS';
    this.setText('pk-sub', opts.sub || subs[opts.mode] || '');
    this.setText('pk-timer', '');
    // in a match it opens under the top bar, whose clock shows the time left to pick (their video)
    const pe = this.el.picker;
    pe.classList.toggle('below-bar', opts.mode === 'match' || opts.mode === 'repick');
    // (and the world above it, behind the bar, blurred as well)
    this.el.pkblur.classList.remove('closing');
    this.el.pkblur.classList.toggle('hidden', !pe.classList.contains('below-bar'));
    // opening: the header drops in, the slots pop in turn (CSS #picker.opening); a closing one comes back
    clearTimeout(pe._t); clearTimeout(pe._o); clearTimeout(pe._x);
    pe.classList.remove('hidden', 'closing', 'opening', 'pk-done', 'pk-down');
    void pe.offsetWidth;
    pe.classList.add('opening');
    pe._o = setTimeout(() => pe.classList.remove('opening'), 700);
    this.el['pk-grid'].dataset.slot = '';
    this.renderPicker();
    Sfx.play('click', 0.7);
  },
  pickerTimer(t) {
    // (a match's first pick: the top bar's clock has it; between rounds it's the next round's start)
    if (G.uiOpen === 'picker' && this.picker && this.picker.mode === 'repick') this.setText('pk-timer', Math.max(0, Math.ceil(t)) + 's');
  },
  pickSlot(s) { if (!this.picker || this.picker.done) return; this.picker.slot = s; this.renderPicker(); Sfx.play('click', 0.5); },
  /** the four the picker fills: the range's own, or your match loadout */
  pickLoadout(pk) { return pk && pk.range ? Settings.data.rangeLoadout : matchLoadout(); },
  pickIcon(id) { return Progress.wrapIcon(id, Progress.wearOf(id)) || this.icons[id]; },
  renderPicker() {
    const pk = this.picker, lo = this.pickLoadout(pk);
    this.pickKeep();
    this.el['pk-slots'].innerHTML = [0, 1, 2, 3].map(s => `<button class="pk-slot ${s === pk.slot ? 'on' : ''} ${pk.filled[s] ? '' : 'open'}" data-s="${s}" style="--i:${s}">${pk.filled[s] ? `<img src="${this.pickIcon(lo[s])}" alt="">` : ''}<span>${SLOT_NAMES[s]}</span></button>`).join('');
    this.el['pk-slots'].querySelectorAll('.pk-slot').forEach(b => b.onclick = () => this.pickSlot(+b.dataset.s));
    this.el['pk-slotname'].textContent = pk.done ? 'Ready!' : 'Choose your ' + SLOT_NAMES[pk.slot].toLowerCase();
    this.el['pk-slotname'].classList.toggle('ready', !!pk.done);
    // (a match: weapons you haven't unlocked aren't here at all; the lobby's Weapons menu sells them.
    // A private server lends you every one, like the range)
    const list = WEAPONS_BY_SLOT[pk.slot].filter(d => pk.range || Net.ps || Progress.owns(d.id));
    const tiles = [`<button class="pk-tile rnd" data-id="random" style="--i:0"><span class="ic">${SHUFFLE_SVG}</span><span class="nm">Random</span></button>`]
      .concat(list.map((d, i) => `<button class="pk-tile ${pk.filled[pk.slot] && lo[pk.slot] === d.id ? 'on' : ''}" data-id="${d.id}" style="--i:${i + 1}" title="${escapeHtml(d.blurb)}"><img src="${this.pickIcon(d.id)}" alt=""><span class="nm">${d.name}</span></button>`));
    // a new slot's weapons pop in one after another (only when the slot changed: not on a re-draw)
    const grid = this.el['pk-grid'];
    if (grid.dataset.slot !== String(pk.slot)) { grid.dataset.slot = pk.slot; grid.classList.remove('in'); void grid.offsetWidth; grid.classList.add('in'); }
    grid.innerHTML = tiles.join('');
    grid.querySelectorAll('.pk-tile').forEach(b => b.onclick = () => {
      if (this.picker !== pk || pk.done) return;
      const s = pk.slot, id = b.dataset.id === 'random' ? pick(list).id : b.dataset.id;
      const from = b.getBoundingClientRect();
      lo[s] = id;
      pk.filled[s] = true;
      Settings.save();
      Sfx.play('equip', 0.8);
      if (pk.fresh) {
        // go to the next empty slot. Once all four are chosen: the last one flies into its slot and
        // the picker says Ready (their ask, 2026-12-08), the weapons on offer fading out as it goes;
        // once it has landed (its pop done) the four you chose go down and fade, and the picker
        // closes (their ask, 2026-12-09). The mouse is taken now, while this click still counts as one
        const next = [1, 2, 3, 4].map(k => (s + k) % 4).find(x => !pk.filled[x]);
        if (next === undefined) {
          pk.done = true;
          this.renderPicker();
          const pe = this.el.picker;
          pe.classList.add('pk-done');
          if (G.state !== 'lobby') Input.lock();
          this.flyToSlot(id, from, s, () => {
            if (this.picker !== pk) return;
            pe.classList.add('pk-down');
            clearTimeout(pe._x);
            pe._x = setTimeout(() => { if (this.picker === pk) this.closePicker(true); }, 380);
          });
          return;
        }
        pk.slot = next;
      }
      this.renderPicker();
      this.flyToSlot(id, from, s);
    });
  },
  /** the weapon you picked flies from its tile into its slot, which pops as it lands (then landed(),
      once the pop is done) */
  flyToSlot(id, from, s, landed) {
    const dst = this.el['pk-slots'].children[s], img = dst && dst.querySelector('img'), src = this.pickIcon(id);
    if (!img || !src) { if (landed) landed(); return; }
    const to = img.getBoundingClientRect(), z = this.scale, w = from.width * 1.1 / z, h = w / 2;     // (rects: screen pixels; the page: zoomed by z)
    const f = document.createElement('img');
    f.className = 'pkfly'; f.src = src; f.alt = '';
    Object.assign(f.style, { left: ((from.left + from.width / 2) / z - w / 2) + 'px', top: ((from.top + from.height * 0.36) / z - h / 2) + 'px', width: w + 'px', height: h + 'px' });
    document.body.appendChild(f);
    img.style.opacity = 0;
    const dx = (to.left + to.width / 2 - (from.left + from.width / 2)) / z, dy = (to.top + to.height / 2 - (from.top + from.height * 0.36)) / z;
    const k = Math.min(to.width / z / w, to.height / z / h);
    f.animate([{ transform: 'translate(0px, 0px) scale(1) rotate(-8deg)' }, { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(0deg)` }],
      { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).onfinish = () => {
      f.remove();
      img.style.opacity = '';
      img.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }).onfinish = () => { if (landed) landed(); };
    };
  },
  /** while you pick weapons (their ask, 2026-12-10: a new match, and every time the picker opens),
      nothing in your hands: not in first person, not on your body (others see you empty-handed too:
      net.js). You're still there to be seen and hit (picking only stops you moving: match.js frozen).
      They come back when it shuts. Only where you carry weapons: a match, the range */
  pickBare(on) {
    const p = G.player;
    if (!p || (G.state !== 'match' && G.state !== 'range') || !!p.unarmed === on) return;
    p.setUnarmed(on);
    this.onWeaponChanged();
  },
  /** the round has started, or you're back up, with the picker still open (their ask, 2026-12-14: it stays open;
      you're in the round empty-handed, seen so, and can walk about while you pick once the fight's on). Nothing but
      you shuts it till the match is over (their ask, 2026-12-23): all four picked, Esc, its key (the slots not
      picked keep what they had) */
  pickerLive() {
    const pk = this.picker, p = G.player;
    if (G.uiOpen !== 'picker' || !pk) return;
    pk.live = true; pk.closable = true;
    this.setText('pk-timer', '');
    this.pickKeep();
    if (pk.done) return;
    // (walking about meanwhile: with a keyboard. A controller's sticks and a touch screen's are the menu's till it's shut)
    const keys = Input.scheme === 'mkb', out = `${this.pickOut()} shuts this (slots you haven't picked keep theirs).`;
    this.setText('pk-sub', Combat.ffa && p.alive && p.shieldT > 0 ? `You're back up, behind your shield: it holds while you pick${keys ? ', moving drops it' : ''}. ${out}`
      : `The round's on, but take your time${keys ? ': you can move while you pick' : ''}. ${out}`);
  },
  /** what shuts the picker, the way you're playing: a key, a controller's button, or on a touch screen, which has neither, its own (pickKeep) */
  pickOut() { return { touch: 'Done', pad: 'B' }[Input.scheme] || 'Esc'; },
  pickKeep() { const pk = this.picker; this.el['pk-keep'].classList.toggle('hidden', !pk || !pk.closable || !!pk.done || Input.scheme !== 'touch'); },
  /** silent = closed by the game (timer / round start), not by the player */
  closePicker(silent) {
    if (G.uiOpen !== 'picker') return;
    const pk = this.picker, pe = this.el.picker;
    // it fades out (0.3 s, sinking a little) rather than vanishing
    clearTimeout(pe._t);
    pe.classList.add('closing');
    this.el.pkblur.classList.add('closing');
    clearTimeout(pe._x);
    pe._t = setTimeout(() => { pe.classList.add('hidden'); pe.classList.remove('closing', 'opening', 'pk-done', 'pk-down'); this.el.pkblur.classList.add('hidden'); this.el.pkblur.classList.remove('closing'); }, 300);
    G.uiOpen = null;
    this.picker = null;
    const p = G.player;
    this.pickBare(false);
    if (G.state === 'range') { p.setLoadout(Settings.data.rangeLoadout); this.renderHotbar(); this.onWeaponChanged(); }
    else if (G.state === 'match') Match.applyPicks(pk);
    if (pk && pk.onDone) pk.onDone();
    if (!silent && G.state !== 'lobby') Input.lock();   // a click on READY counts as the gesture for the lock
  },

  // ------------------------------------------------------------ server list (online, in the lobby)
  openServers() {
    if (!Net.online || G.uiOpen || Menus.onPad()) return;
    G.uiOpen = 'servers';
    Input.unlock();
    $('servers').classList.remove('hidden');
    $('sv-list').innerHTML = '<div class="sub">Loading…</div>';
    $('sv-social').innerHTML = '';
    Net.list();
    Social.loadServers();                                // (private servers, friends online: social.js)
    clearInterval(this.svT);
    this.svT = setInterval(() => Net.list(), 2000);     // counts stay current while it's open
    Sfx.play('click', 0.7);
  },
  closeServers() {
    clearInterval(this.svT);
    $('servers').classList.add('hidden');
    if (G.uiOpen === 'servers') G.uiOpen = null;
  },
  renderServers() {
    if (G.uiOpen !== 'servers' || !Net.rooms) return;
    $('sv-list').innerHTML = Net.rooms.map(r => {
      const here = r.id === Net.room, full = r.n >= Net.max;
      const right = here ? '<span class="sv-here">YOU\'RE HERE</span>' : `<button class="btn" data-r="${r.id}" ${full ? 'disabled' : ''}>${full ? 'FULL' : 'JOIN'}</button>`;
      return `<div class="sv-row${here ? ' here' : ''}"><span class="sv-n">Server ${r.id}</span><span class="sv-c">${r.n}/${Net.max} players</span>${right}</div>`;
    }).join('');
    $('sv-list').querySelectorAll('button[data-r]').forEach(b => b.onclick = () => { Net.joinRoom(+b.dataset.r); this.closeServers(); });
  },


  // ------------------------------------------------------------ menu + settings
  toggleMenu(on) {
    const open = on === undefined ? G.uiOpen !== 'menu' : on;
    if (open && G.uiOpen && G.uiOpen !== 'menu') return;
    // (their ask, 2026-12-10: it animates. Opening: the screen fades in, its parts come in from their
    // sides, its rows rise in turn; shutting: a quick fade. CSS #menu.opening / .closing, .st-list.in)
    const m = this.el.menu;
    clearTimeout(m._t);
    if (open) {
      if (m.classList.contains('hidden') || m.classList.contains('closing')) {
        m.classList.remove('hidden', 'closing'); m.classList.add('opening');
        m._t = setTimeout(() => m.classList.remove('opening'), 450);
      }
    } else if (!m.classList.contains('hidden')) {
      m.classList.remove('opening'); m.classList.add('closing');
      m._t = setTimeout(() => { m.classList.add('hidden'); m.classList.remove('closing'); }, 170);
    }
    G.uiOpen = open ? 'menu' : null;
    if (open) { Input.unlock(); this.renderAccount(); SetUI.opened(); }
    else { SetUI.closed(); if (G.state !== 'lobby' && G.state !== 'spec') Input.lock(); }     // (watching a match keeps the cursor: clicks pick who you watch)
    Sfx.play('click', 0.6);
  },
  /** the settings were loaded again (a login, the monitor measured): the menu and the FPS show them */
  /** the keys in the hints on the screen: yours (Hotkeys, binds.js); a controller's with a controller */
  keyHints() {
    document.querySelectorAll('[data-hk]').forEach(el => { const k = el.querySelector('kbd'); if (k) k.textContent = Binds.label(el.dataset.hk); });
  },
  refreshSettings() {
    SetUI.clean();
    $('tr-fps').classList.toggle('hidden', !Settings.data.showFps);
    this.buildCrosshair(); this.applyLook();
    if (Sfx.master) Sfx.master.gain.value = Settings.data.volume;
    if (G.uiOpen === 'menu') SetUI.render();
  },
  applySetting(key) {
    const d = Settings.data;
    if (key === 'volume' && Sfx.master) Sfx.master.gain.value = d.volume;
    if (key === 'quality' || key === 'dynRes') World.applyQuality();
    if (key === 'showFps') $('tr-fps').classList.toggle('hidden', !d.showFps);
    if (key.startsWith('ch')) this.buildCrosshair();
    if (UI_LOOK_KEYS.includes(key) || /^(hm|sc[A-Z]|dmg[A-Z])/.test(key)) this.applyLook();
    if (key === 'duelReq' && typeof Net !== 'undefined') Net.sendMe();          // (the server says no to a challenge for you)
    if (key === 'recvGifts') Account.saveNow();                                  // (the server reads it in your save)
    if (key === 'staticCrosshair' || key === 'crosshairWhileAiming') this.last.ch = null;
    if (key === 'ctrlScheme') Input.setScheme();
    if (key === 'binds') { Input.clearHeld(); Binds.build(); this.keyHints(); }
    if (key.startsWith('touch') && typeof Mobile !== 'undefined') Mobile.apply();      // (touch controls: mobile.js. Not "Touch": the browser has one)
  },
  /** the account chip (top), and Settings, Account: your Display Name (CHANGE), @Username and User ID,
      as Roblox's (account.js) */
  renderAccount() {
    const u = Account.user;
    const chip = $('acct');
    chip.classList.toggle('hidden', !u);
    if (u) $('acct-name').innerHTML = Progress.badgeHtml(Progress.level().lv, Settings.data.streak, escapeHtml(Account.shownName()));
    const m = $('m-acct');
    if (!m) return;
    if (!u) {
      m.innerHTML = `<div class="row-between"><span style="color:#9aa4b5">Playing as a guest (${escapeHtml(Settings.data.name)}).</span><button class="btn dark" id="m-login">LOG IN / SIGN UP</button></div>`;
      $('m-login').onclick = () => { this.toggleMenu(false); Boot.showAuth(); };
      return;
    }
    const d = Settings.data, wait = u.dnNext > Date.now() ? new Date(u.dnNext).toLocaleDateString() : '';
    m.innerHTML = `<div class="ac-top"><img class="ac-pic" src="${this.headshot({ colors: Avatar.of(d) })}" alt="">`
      + `<div class="ac-who"><div class="ac-dn">${escapeHtml(Account.shownName())}</div><div class="ac-un">@${escapeHtml(u.name)}</div></div>`
      + '<button class="btn dark" id="m-logout">LOG OUT</button></div>'
      + `<div class="ac-row"><span class="ac-k">Display Name</span><span class="ac-v" id="ac-dn">${escapeHtml(Account.shownName())}</span>`
      + `<span class="ac-btns" id="ac-dn-b"><button class="btn sm" id="ac-dn-edit"${wait ? ' disabled' : ''}>CHANGE</button></span></div>`
      + `<div class="ac-err info" id="ac-dn-err">${wait ? 'You can change it again on ' + wait + '.' : ''}</div>`
      + `<div class="ac-row"><span class="ac-k">Username</span><span class="ac-v">@${escapeHtml(u.name)}</span><span></span></div>`
      + `<div class="ac-row"><span class="ac-k">User ID</span><span class="ac-v" id="ac-id">${u.id ? u.id : '<span class="ac-k">None yet: this account is kept in this browser only</span>'}</span><span></span></div>`
      + '<div class="ac-note">Your <b>Display Name</b> is what everyone sees: your name tag, the chat and the player list. It doesn\'t have to be unique, '
      + 'and you can change it once every 7 days. Your <b>Username</b> is how you log in and how friends find you: it never changes. '
      + 'Your <b>User ID</b> is your account\'s number.</div>';
    $('m-logout').onclick = () => Account.logOut();
    $('ac-dn-edit').onclick = () => this.editDisplayName();
  },
  /** Settings, Account: CHANGE turns the Display Name into a box to type the new one in */
  editDisplayName() {
    const v = $('ac-dn'), b = $('ac-dn-b'), err = $('ac-dn-err');
    if (!v || !b || !err) return;
    v.innerHTML = '<input type="text" id="ac-dn-in" maxlength="20" autocomplete="off" spellcheck="false">';
    b.innerHTML = '<button class="btn sm green" id="ac-dn-save">SAVE</button><button class="btn sm dark" id="ac-dn-cancel">CANCEL</button>';
    err.textContent = '3-20 letters, numbers, _ or spaces.'; err.className = 'ac-err info';
    const inp = $('ac-dn-in');
    inp.value = Account.shownName();
    inp.focus(); inp.select();
    const save = async () => {
      const btn = $('ac-dn-save');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      const e = await Account.setDisplayName(inp.value);
      if (!$('ac-dn-in')) return;                         // (the menu moved on meanwhile)
      if (e) { err.textContent = e; err.className = 'ac-err'; btn.disabled = false; inp.focus(); return; }
      this.renderAccount();
      Lobby.refreshStats();
      Chat.system(`Your Display Name is now ${Account.shownName()}.`);
    };
    $('ac-dn-save').onclick = save;
    $('ac-dn-cancel').onclick = () => this.renderAccount();
    // (typing here is only for the name: not the game's keys, not Escape's close)
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); this.renderAccount(); }
    });
    inp.addEventListener('keyup', e => e.stopPropagation());
  },
  showPauseHint(on) { this.el.lockhint.classList.toggle('hidden', !on); },

  /** the wheel over something that only scrolls sideways (the Pass's tiers, a row of rewards): it scrolls that, smoothly,
      as Shift and the wheel would. Over something that scrolls up and down, or at the strip's end: as it was (the page) */
  wheelSide(e) {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    for (let el = e.target; el && el.nodeType === 1 && el !== document.body; el = el.parentElement) {
      if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) continue;
      const cs = getComputedStyle(el);
      if (/auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) return;
      if (!/auto|scroll/.test(cs.overflowX) || el.scrollWidth <= el.clientWidth + 1) continue;
      const d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? el.clientWidth : 1), max = el.scrollWidth - el.clientWidth;
      const now = performance.now(), from = el._wx !== undefined && now - el._wxT < 350 ? el._wx : el.scrollLeft;
      const to = Math.max(0, Math.min(max, from + d));
      if (Math.abs(to - from) < 0.5) return;
      el._wx = to; el._wxT = now;
      el.scrollTo({ left: to, behavior: 'smooth' });
      e.preventDefault();
      return;
    }
  },

  // ------------------------------------------------------------ name tags (and where the chat bubbles go: bubbles.js)
  /** a name tag (their ask, 2026-12-16, as their Rivals video). The lobby: the level's rosette, the name (white, or
      the name colour they bought), what they play on, their @username under it. A match: a teammate's name in your
      side's colour, their health under it (the level is on the top bar there: updateScore). The range's dummies:
      their distance */
  tagHtml(a) {
    const hp = '<div class="hp"><i></i></div>';
    // (a DPS Rig (rigs.js, their video): its damage a second, big, the damage it's taken under it, the bar that runs out
    // till they start again)
    if (a.rigKind === 'd') return `<div class="tg dps"><div class="tg-dps">DPS: <b>0.0</b></div><div class="tg-tot">Total: <b>0.0</b></div><div class="tg-rst"><i></i></div></div>`;
    if (a.kind === 'dummy') return `<div class="tg dummy"><div class="tg-n">${escapeHtml(a.name)}</div>${hp}</div>`;
    if (G.state !== 'lobby') return `<div class="tg"><div class="tg-n" style="color:${this.teamColor(a)}">${escapeHtml(a.name)}</div>${a.kind === 'npc' ? '' : hp}</div>`;
    const pid = a.isPlayer ? Settings.data.paint : a.paint, paint = pid && PAINT_BY_ID[pid], u = this.userOf(a);
    const name = a.isPlayer && Account.user ? Account.shownName() : a.name;
    return `<div class="tg lb"><div class="tg-r">${Progress.badgeHtml(Progress.badgeOf(a).lv, 0)}`
      + `<span class="tg-n"${paint ? ` style="color:${paint.color}"` : ''}>${escapeHtml(name)}</span><i class="tg-dv">${socSvg(this.devOf(a), 'dv')}</i></div>`
      + (u ? `<div class="tg-u">@${escapeHtml(u)}</div>` : '') + (a.isPlayer || a.kind === 'npc' || (a.kind === 'remote' && a.ctx === 'lobby') ? '' : hp) + '</div>';
  },
  /** someone's @username: yours (logged in), theirs online (a guest has none), a bot's own (Progress.botProfile) */
  userOf(a) {
    if (a.isPlayer) return Account.user ? Account.user.name : null;
    const p = a.netId && Net.players && Net.players.get(a.netId);
    if (p) return p.u || null;
    return a.kind === 'npc' || a.kind === 'bot' ? Progress.botProfile(a.name).user : null;
  },
  _p: new THREE.Vector3(), _d: new THREE.Vector3(),
  updateTags(dt) {
    const cam = World.camera, W = View.w, H = View.h;
    this.losT -= dt;
    const doLos = this.losT <= 0;
    if (doLos) this.losT = 0.15;
    const me = G.player, results = G.state === 'match' && Match.phase === 'results';
    // (Hide Teammate Display, Settings: no teammates' tags in a match)
    const hideTeam = Settings.data.hideTeam && (G.state === 'match' || G.state === 'spec');
    for (const a of G.agents) {
      const self = a.isPlayer;
      // yours: your tag over your head in the lobby while the camera's behind you (their ask, 2026-12-16: you see your
      // own, as the others see it); your bubbles wherever it's behind you
      const selfTag = self && G.cam.mode === 'tp' && G.state === 'lobby';
      if (self && !selfTag) {
        if (a.tagEl && a.tagShown) { a.tagEl.classList.add('off'); a.tagShown = false; }
        if (!(a.bub && G.cam.mode === 'tp')) { if (a.bub) Bubbles.place(a, 0, 0, 1, 0, false); continue; }
      }
      // (over the head: crouching or sliding, it comes down smoothly with it, not at once: their ask, 2026-12-16)
      a.tagHt = a.tagHt === undefined ? a.height : damp(a.tagHt, a.height, 14, dt);
      const p = this._p.set(a.pos.x, a.pos.y + a.tagHt + 0.35, a.pos.z);
      const dist = p.distanceTo(cam.position);
      // (watching a match: the tags the one you watch sees, their side's)
      const enemy = G.state === 'match' ? Combat.canHurt(me, a) : G.state === 'spec' ? (Combat.ffa ? a !== Spec.target : a.team !== Spec.team) : false;
      // behind a wall: no tag, no bubbles (anyone's now, not only an enemy's: their ask, 2026-12-16). Rails and
      // thin things don't hide them (the camera's own test)
      if (doLos || a.tagVisible === undefined) {
        const d = this._d.copy(p).sub(cam.position).normalize();
        a.tagVisible = self || World.raycast(cam.position, d, dist, true) >= dist - 0.3;
      }
      p.project(cam);
      const onScreen = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2;
      const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
      // smaller with distance, as a sign in the world would be: full size at TAG_NEAR metres (within TAG_K). The
      // range's dummies stay full size (their tags are signs: how far they are)
      // (a DPS Rig's numbers: a sign over it as big as it is in the world (their video's BillboardGui), nearer bigger)
      const k = a.rigKind === 'd' ? clamp(9 / Math.max(dist, 0.1), 0.3, 2.4) : a.kind === 'dummy' ? 1 : clamp(TAG_NEAR / Math.max(dist, 0.1), TAG_K[0], self ? 1 : TAG_K[1]);     // (yours: never bigger than full size, the camera's close)
      let top = y;                 // (where the bubbles sit: on the tag, else on the head)
      if (!self || selfTag) {
        // in a match you see your teammates' tags only, never an enemy's (their ask, 2026-12-09); none past TAG_FAR
        // (Roblox's NameDisplayDistance, 100 studs)
        const far = a.kind === 'dummy' ? 140 : TAG_FAR;
        // (a DPS Rig's: only while it counts, none till it's hit: their correction, 2026-12-22)
        const dps = a.rigKind === 'd' ? Rigs.numbers(a) : null;
        const show = self ? a.alive && onScreen
          : a.alive && !enemy && !VM.of(a) && !a.netHidden && onScreen && dist < far && a.tagVisible && !results && !hideTeam && (a.rigKind !== 'd' || !!dps) && !a.tagOff;          // (tagOff: a Humanoid's DisplayDistanceType None)
        // (yours is drawn again when your name, level, name colour or account change)
        const sig = self ? [Account.user ? Account.shownName() + '@' + Account.user.name : a.name, Progress.badgeOf(a).lv, Settings.data.paint].join() : '';
        if (self && a.tagEl && a.tagSig !== sig) { a.tagEl.remove(); a.tagEl = null; }
        if (!a.tagEl) {
          a.tagSig = sig;
          a.tagEl = document.createElement('div');
          a.tagEl.className = a.rigKind === 'd' ? 'tag sign off' : 'tag off';
          a.tagEl.innerHTML = this.tagHtml(a);
          this.el.nametags.appendChild(a.tagEl);
          a.tagHp = a.tagEl.querySelector('.hp i');
          if (a.rigKind === 'd') { const b = a.tagEl.querySelectorAll('b'); a.tagDps = b[0]; a.tagTot = b[1]; a.tagRst = a.tagEl.querySelector('.tg-rst i'); a.tagNums = ''; }
          a.tagH = a.tagEl.firstChild.offsetHeight;
          a.tagShown = false; a.tagKey = ''; a.tagBarOn = true;
        }
        if (show !== a.tagShown) { a.tagEl.classList.toggle('off', !show); a.tagShown = show; }
        // (placed while it shows, and while it fades out)
        if (onScreen) {
          const key = `${x.toFixed(1)},${y.toFixed(1)},${k.toFixed(3)}`;
          if (key !== a.tagKey) { a.tagKey = key; a.tagEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(3)})`; }
          const z = 2000 - Math.round(dist * 10);           // (a nearer one's over a further one's)
          if (z !== a.tagZ) { a.tagZ = z; a.tagEl.style.zIndex = z; }
        }
        if (show) {
          top = y - (a.tagH + 3) * k;
          if (a.tagDps) {
            const t = dps.dps.toFixed(1) + '|' + dps.total.toFixed(1);
            if (t !== a.tagNums) { a.tagNums = t; a.tagDps.textContent = dps.dps.toFixed(1); a.tagTot.textContent = dps.total.toFixed(1); }
            a.tagRst.style.width = (dps.left * 100).toFixed(1) + '%';
          }
          if (a.tagHp) {
            // (Health "inf" (a Rig's, rigs.js): always full)
            const f = a.hp / a.maxHp, w = Number.isFinite(f) ? Math.round(clamp(f, 0, 1) * 100) : 100;
            if (w !== a.tagHpW) { a.tagHp.style.width = w + '%'; a.tagHp.style.background = w > 50 ? '#41d67a' : w > 25 ? '#ffd24a' : '#ff5a52'; a.tagHpW = w; }
            // (a map's Rig's: when its Humanoid's HealthDisplayType says. As Roblox's do by themselves: once it's hurt)
            const bar = !a.mapRig || a.tagBar === 'on' || (a.tagBar !== 'off' && f < 1);
            if (bar !== a.tagBarOn) { a.tagBarOn = bar; a.tagHp.parentNode.style.visibility = bar ? '' : 'hidden'; }
          }
        }
      }
      // (yours too, over your head, whenever the camera's behind you (their ask, 2026-12-16: you couldn't see your own); the
      // arms on the screen, someone else's you're watching through: theirs aren't)
      if (a.bub) Bubbles.place(a, x, top, clamp(k, BUB_K[0], BUB_K[1]), dist, a.alive && onScreen && a.tagVisible && !a.netHidden && (self || !VM.of(a)));
    }
  },

  // ------------------------------------------------------------ per frame
  _pp: new THREE.Vector3(), _pv: new THREE.Vector3(),
  update(dt) {
    const p = G.player;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 0.5) {
      $('tr-fps').textContent = Math.round(this.fpsN / this.fpsAcc) + ' FPS';
      this.fpsAcc = 0; this.fpsN = 0;
    }
    const hp = Math.ceil(p.hp);
    if (this.last.hp !== hp) {
      this.last.hp = hp;
      this.el['hp-num'].textContent = hp;
      const bar = this.el['hp-bar'];
      bar.style.width = (hp / p.maxHp * 100) + '%';
      const f = hp / p.maxHp;     // the owner's colours: green 66,239,138 / pink 255,85,127
      // the number rides the end of the bar, white once the bar gets too short to hold it
      this.el.hpbox.style.setProperty('--hp-x', `max(${(f * 100).toFixed(1)}%, 50px)`);
      this.el['hp-num'].classList.toggle('out', f * (bar.parentElement.clientWidth || 300) < 54);
      // green bar (their 85,255,127), pink when low; the number is a darker shade of the bar
      const low = f <= 0.25;
      bar.style.background = low ? 'rgb(255,85,127)' : 'rgb(85,255,127)';
      this.el.hpbox.style.setProperty('--hp-dark', low ? 'rgb(130,25,55)' : 'rgb(24,110,52)');
    }
    const away = G.state !== 'lobby';
    if (this.last.away !== away) { this.last.away = away; $('btn-leave').classList.toggle('hidden', !away); }
    const sv = Net.online && !away;     // the server list: online, from the lobby
    if (this.last.sv !== sv) { this.last.sv = sv; $('btn-servers').classList.toggle('hidden', !sv); }
    // (the lobby too, once an admin's given themselves weapons there: admin.js)
    const showHud = (this.hudMode === 'combat' || (this.hudMode === 'lobby' && !p.unarmed)) && p.alive && Match.phase !== 'results' && !G.uiOpen;
    // (hurt in the lobby with empty hands, by an admin's weapons there: your health shows till it's full again)
    const showHp = showHud || (this.hudMode === 'lobby' && p.alive && p.hp < p.maxHp && !G.uiOpen);
    if (this.last.hud !== showHud + ':' + showHp) {
      this.last.hud = showHud + ':' + showHp;
      // (the health, ammo, hotbar and key strip fade: CSS transitions opacity, then visibility)
      for (const el of [this.el.hpbox, this.el.ammo, this.el.hotbar, $('keystrip')]) { const on = el === this.el.hpbox ? showHp : showHud; el.style.visibility = on ? 'visible' : 'hidden'; el.style.opacity = on ? 1 : 0; }
    }
    // watching someone through their eyes (you're out): their crosshair
    const wch = VM.owner() !== p ? VM.owner() : null;
    const chVis = showHud || (!!wch && !G.uiOpen && Match.phase !== 'results');
    if (this.last.chVis !== chVis) { this.last.chVis = chVis; this.el.crosshair.style.visibility = chVis ? 'visible' : 'hidden'; }
    // the screen's edge goes red as your health goes down, and beats when it's low
    const miss = this.hudMode === 'combat' && p.alive ? 1 - p.hp / p.maxHp : 0;
    const lv = Math.round(clamp(miss * 1.25 - 0.2, 0, 0.9) * 20) / 20, crit = p.alive && miss >= 0.75;
    if (lv !== this.last.lowhp) { this.last.lowhp = lv; this.el.lowhp.style.opacity = lv; }
    if (crit !== this.last.lowCrit) { this.last.lowCrit = crit; this.el.lowhp.classList.toggle('crit', crit); }
    this.updateDmgDir(dt);
    // the killer card keeps up with their health; it goes once you're back up
    if (this.kcA) {
      if (p.alive || G.state !== 'match') this.killerCard(null);
      else {
        const w = this.kcA.alive ? Math.round(this.kcA.hp / this.kcA.maxHp * 100) : 0;
        if (w !== this.kcW) { this.kcW = w; this.kcBar.style.width = w + '%'; this.kcBar.classList.toggle('low', w <= 25); }
      }
    }
    // crosshair
    const S = Settings.data;
    this.spread = Math.max(0, this.spread - dt * 60);
    const cw = wch || p;
    const move = Math.min(8, Math.hypot(cw.vel.x, cw.vel.z) * 0.5);
    const g0 = Math.round(S.chGap * (S.chScale || 1));
    const gap = S.staticCrosshair ? g0 : Math.round((g0 + this.spread + move + (cw.grounded ? 0 : 6)) * (1 - cw.ads * 0.7));
    // no crosshair while emoting; the Uzi aims over its sights, so it keeps the crosshair
    // (Aiming Animation off: no sights come up, so the crosshair stays). Disabled, or inspecting
    // (unless Show While Inspecting): none (Settings, Crosshair)
    const hideCh = S.chOff || VM.scoped() || (cw.inspecting > 0 && !S.chInspect) || (cw.ads > 0.5 && !S.crosshairWhileAiming && !cw.weapon.adsCross && (S.aimAnim !== false || cw.weapon.scope)) || (!wch && G.cam.mode !== 'fp' && !PlayerCtl.tpFight);
    const key = gap + ':' + (hideCh ? 1 : 0);
    if (key !== this.last.ch) {
      this.last.ch = key;
      this.chPlace(this.ch, gap);
      this.el.crosshair.style.opacity = hideCh ? 0 : 1;
    }
    // aiming a gun: the screen's edge darkens a little as the view zooms in (their ask, 2026-12-10, measured
    // on their Rivals video: nothing in the middle, about a tenth at the sides, a fifth in the corners)
    const vig = G.cam.mode === 'fp' && !VM.scoped() && (cw.alive || cw === wch) ? Math.round(clamp(cw.ads || 0, 0, 1) * 20) / 20 : 0;
    if (vig !== this.last.adsvig) { this.last.adsvig = vig; this.el.adsvig.style.opacity = vig; }
    // speed lines: in above run speed (slide, slide jump, blast), redrawn 20 times a second
    const fast = p.alive && G.cam.mode === 'fp' ? clamp((Math.hypot(p.vel.x, p.vel.z, p.vel.y * 0.5) - RUN_SPEED * 1.3) / 12, 0, 1) : 0;
    this.slK = damp(this.slK || 0, fast, 8, dt);
    if (this.slK > 0.03) {
      if ((this.slT = (this.slT || 0) - dt) <= 0) { this.slT = 0.05; this.drawSpeedLines(this.slK); this.slOn = true; }
    } else if (this.slOn) { this.slOn = false; this.drawSpeedLines(0); }
    this.updateWeaponStats(dt);
    // crosshair turns to an X while sliding, easing with the camera tilt (Static: it doesn't, their ask 2026-12-10)
    // (and its own Rotation, Settings)
    const rot = (S.chRot || 0) + (S.staticCrosshair ? 0 : Math.round(clamp((PlayerCtl.slideRoll || 0) / PlayerCtl.SLIDE_ROLL, 0, 1) * 45));
    if (this.last.chRot !== rot) { this.last.chRot = rot; this.el.crosshair.style.rotate = rot + 'deg'; }
    this.updateReload(p);
    this.updateCharge(p);
    if (this.hmT > 0) { this.hmT -= dt; if (this.hmT <= 0) this.el.hitmarker.style.opacity = 0; }
    // grenade: aim arc + fuse countdown
    const cooking = p.alive && (p.nadeState === 'pull' || p.nadeState === 'cocked') && (G.cam.mode === 'fp' || PlayerCtl.tpFight);
    if (cooking) {
      p.throwParams(this._pp, this._pv);
      FX.predict(this._pp, this._pv, p.cooking ? p.cookT : p.weapon.fuse);
      const txt = p.cooking ? p.cookT.toFixed(1) : p.weapon.fuse.toFixed(1);
      this.setText('cook', txt);
      const danger = p.cooking && p.cookT < 1;
      if (this.last.cookD !== danger) { this.last.cookD = danger; this.el.cook.classList.toggle('danger', danger); }
    } else if (this.last.cooking) FX.hidePredict();
    if (this.last.cooking !== cooking) { this.last.cooking = cooking; this.el.cook.classList.toggle('hidden', !cooking); }
    // hotbar cooldowns (a few times a second is plenty)
    this.hotT -= dt;
    if (this.hotT <= 0 && this.hudMode === 'combat') {
      this.hotT = 0.2;
      this.updateHotbarCounts();
      if (p.weapon.throwable) this.onAmmo();
    }
    // scope, hurt, flash
    const sc = VM.scoped() && (p.alive || !!wch);
    if (this.last.scope !== sc) { this.last.scope = sc; this.el.scope.classList.toggle('hidden', !sc); }
    if (this.hurtT > 0) { this.hurtT = Math.max(0, this.hurtT - dt); this.el.hurt.style.opacity = Math.min(1, this.hurtT * 2.5).toFixed(2); }
    if (this.flashT > 0) { this.flashT = Math.max(0, this.flashT - dt); this.el.flash.style.opacity = Math.min(1, this.flashT / FLASH_FADE).toFixed(2); this.last.flash = 1; }
    else if (this.last.flash !== 0) { this.el.flash.style.opacity = 0; this.last.flash = 0; }
    const hint = G.cam.mode === 'fp' && (G.state !== 'lobby' || !p.unarmed) && !Input.locked && Input.scheme === 'mkb' && !G.uiOpen && !Chat.isTyping() && Match.phase !== 'results' && !Input.cursorFree();     // (watching, the cursor is meant to show)
    if (this.last.lock !== hint) { this.last.lock = hint; this.el.lockhint.classList.toggle('hidden', !hint); }
    this.updatePlayerList(dt);
    // Tab: the board, the world blurred behind it (also on the results screen)
    // (touch: its button opens it till the next tap anywhere, mobile.js)
    const tab = (G.state === 'match' || G.state === 'range' || G.state === 'spec') && (Input.down('Tab') || (typeof Mobile !== 'undefined' && Mobile.boardOpen)) && (!G.uiOpen || G.uiOpen === 'results') && !Chat.isTyping();
    if (tab) this.renderBoard();
    // (it's there at once and gone at once, no pop; while it's up the mouse is let go, the cursor showing
    // (Input.cursorFree: a click doesn't lock it or shoot), and locked again when it goes if it was)
    if (this.last.tab !== tab) {
      this.last.tab = tab;
      this.boardShown = tab;
      this.el.boardbg.classList.toggle('on', tab);
      const b = this.el.board;
      clearTimeout(b._closeT); b.classList.remove('closing');
      if (tab) {
        this.boardT = 0; this.renderBoard(); b.classList.remove('hidden');
        if (Input.locked) { this.boardLocked = true; Input.unlock(); }
      } else {
        b.classList.add('hidden');
        if (this.boardLocked) {
          this.boardLocked = false;
          if (G.cam.mode === 'fp' && !G.uiOpen && !Chat.isTyping() && !Input.cursorFree() && !Input.locked) Input.lock();
        }
      }
    }
    if (this.last.slot !== p.slot) { this.last.slot = p.slot; this.onWeaponChanged(); }
    this.updateTags(dt);
    Bubbles.update(dt);
  },
  /** show a panel (its opening pop is CSS) / hide it after its closing animation (.closing) */
  openPanel(el) { clearTimeout(el._closeT); el.classList.remove('closing', 'hidden'); },
  closePanel(el) {
    if (el.classList.contains('hidden') || el.classList.contains('closing')) return;
    el.classList.add('closing');
    el._closeT = setTimeout(() => { el.classList.remove('closing'); el.classList.add('hidden'); }, 160);
  },
  /** lobby: player list in the top-right corner, open by default, Tab toggles it */
  plistOpen: true,
  updatePlayerList(dt) {
    const el = $('plist');
    const inLobby = G.state === 'lobby';
    if (inLobby && Input.pressed('Tab') && !G.uiOpen && !Chat.isTyping()) { this.plistOpen = !this.plistOpen; this.plistT = 0; }
    // (touch, an admin with weapons out in the lobby: the hotbar's round slots have its spot. admin.js)
    const show = inLobby && this.plistOpen && !(Input.scheme === 'touch' && G.player && !G.player.unarmed);
    if (this.last.plist !== show) { this.last.plist = show; if (show) this.openPanel(el); else this.closePanel(el); }
    if (!show || (this.plistT = (this.plistT || 0) - dt) > 0) return;
    this.plistT = 0.5;
    const s = Settings.data.stats;
    // you: your saved totals; online: everyone in the server (lobby or not) with their totals;
    // offline, lobby NPCs: only what they really did this session
    // (paint: the name colour they chose, as their name tag shows it: tagHtml)
    const you = { id: 0, name: Account.user ? Account.shownName() : G.player.name, wins: s.wins, kills: s.kills, me: true, bd: Progress.badgeOf(G.player), dev: Net.online ? NET_DEV : null, paint: Settings.data.paint };
    const rows = Net.online ? [you].concat([...Net.players.values()].map(p => ({ id: p.id, name: p.name, wins: p.wins, kills: p.kills, bd: { lv: p.lv || 1, sk: p.sk || 0 },
      dev: p.dev, fr: Social.isFriend(p.u), paint: p.paint })))
      : G.agents.filter(a => a.isPlayer || a.kind === 'npc').map(a => a.isPlayer ? you : { name: a.name, wins: a.wins || 0, kills: a.kills || 0, bd: Progress.badgeOf(a), paint: a.paint });
    const nameHtml = r => { const pt = r.paint && PAINT_BY_ID[r.paint]; return `<span class="pn"${pt ? ` style="color:${pt.color}"` : ''}>${escapeHtml(r.name)}</span>`; };
    rows.sort((a, b) => b.wins - a.wins || b.kills - a.kills);
    // (click a row: their card. Online every row has one, offline only yours: the lobby's people aren't players)
    const sel = Social.card ? Social.card.id : -1;
    const html = `<div class="ph"><span>PLAYERS · ${rows.length}</span><span class="v" style="font:inherit">WINS</span><span class="v" style="font:inherit">ELIMS</span></div>` +
      rows.map(r => `<div class="pr${r.me ? ' me' : ''}${r.id === sel ? ' sel' : ''}"${r.id !== undefined ? ` data-id="${r.id}"` : ''}>`
        + `<span class="n">${r.dev ? socSvg(r.dev, 'dv') : ''}${Progress.badgeHtml(r.bd.lv, r.bd.sk, nameHtml(r))}${r.fr ? socSvg('friend', 'fi') : ''}</span>`
        + `<span class="v">${r.wins}</span><span class="v">${r.kills}</span></div>`).join('');
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  },
  /** Tab (their video's board, our colours): a block per side, yours green and theirs pink (FFA:
      one block, your row green), each row a picture, what they play on, the name, damage and elims / deaths / assists;
      under it the mode, the map and the round */
  renderBoard() {
    if ((this.boardT = (this.boardT || 0) - 1) > 0) return;
    this.boardT = 15;
    // (watching a match: as the one you watch sees it)
    const watch = G.state === 'spec', M = watch ? Spec.m : Match, me = G.player, myTeam = watch ? Spec.team : me.team;
    const inMatch = G.state === 'match' || watch, byK = (a, b) => b.kills - a.kills || b.damage - a.damage;
    // (FFA: its points, the most first, in place of the damage)
    const ffa = inMatch && Combat.ffa && M, pts = a => (ffa && M.scores ? M.scores[a.team] | 0 : 0);
    const groups = !inMatch || Combat.ffa ? [{ cls: '', list: G.agents.slice().sort(ffa ? (a, b) => pts(b) - pts(a) || byK(a, b) : byK) }]
      : [{ cls: 'ally', list: G.agents.filter(a => a.team === myTeam).sort(byK) }, { cls: 'enemy', list: G.agents.filter(a => a.team !== myTeam).sort(byK) }];
    const head = `<div class="bd-h"><span></span><span>PLAYER</span><span class="v">${ffa ? 'POINTS' : 'DMG'}</span><span class="v">E / D / A</span><span class="v">PING</span></div>`;
    // ping: yours to the server (offline: none), the others' as their games say; a bot's wobbles a little
    const ping = a => a.isPlayer ? (Net.online ? Net.ping : 0) : a.kind === 'remote' ? (a.netPing || 0) : Math.max(5, (a.ping || 40) + ((G.frame >> 7) + a.name.length) % 5 - 2);
    const bd = a => (b => Progress.badgeHtml(b.lv, b.sk, escapeHtml(a.name)))(Progress.badgeOf(a));
    const you = a => (watch ? a === Spec.target : a.isPlayer);
    const row = a => `<div class="bd-r${you(a) ? ' you' : ''}${a.alive ? '' : ' dead'}${inMatch && Combat.ffa ? (you(a) ? ' ally' : ' enemy') : ''}">`
      + `<img src="${this.headshot(a)}" alt=""><span class="n">${a.kind === 'dummy' ? escapeHtml(a.name) : socSvg(this.devOf(a), 'dv') + bd(a)}</span><span class="v">${ffa ? pts(a) : Math.round(a.damage)}</span><span class="v">${a.kills} / ${a.deaths} / ${a.assists || 0}</span>`
      + `<span class="png">${a.kind === 'dummy' ? '' : Math.round(ping(a)) + ' ms'}</span></div>`;
    const where = inMatch && M ? [M.mode ? M.mode.label : '', M.map ? M.map.name : ''].filter(Boolean).join(' • ') : 'Shooting Range';
    this.el.board.innerHTML = groups.map(g => `<div class="bd-team ${g.cls}">${head}${g.list.map(row).join('')}</div>`).join('')
      + `<div class="bd-foot"><span>${escapeHtml(where)}${watch ? ' · Spectating' : ''}</span><span>${inMatch && M ? (ffa ? 'Most points wins' : 'Round ' + M.round) + (M.code ? ' · Match ID ' + M.code : '') : ''}</span></div>`;
  }
};
