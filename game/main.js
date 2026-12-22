/* =====================================================================
   main.js — boot, the log in / sign up screen and the frame loop.

   FPS cap: VSync follows the monitor; 60-240 run the loop at that rate
   (60 by default). Browsers only show as many frames as the monitor
   refreshes, but a higher loop rate still cuts input delay.
   ===================================================================== */
'use strict';

/* Frames. VSync, or a Max FPS at the screen's refresh rate or under it: one frame per refresh
   (requestAnimationFrame), skipping refreshes to stay under a lower cap. A Max FPS above the
   screen's rate (240 on a 60 Hz screen) runs frames on their own clock between refreshes, as an
   FPS unlocker does: the screen still shows its own rate, each time the newest frame, so what you
   see is closer to your mouse. (2026-12-07: a VSync-only loop was tried against camera stutter and
   rejected: "stuck at 60 FPS". The stutter fixes that stayed: the mouse comes in as it moves, see
   Input in core.js, and the steadier dynamic resolution in world.js.) */
const Loop = {
  fn: null, last: 0, due: 0, hz: 60, raf: null, prevTick: 0, gaps: [], mc: null, fastOn: false,
  start(fn) {
    this.fn = fn;
    this.mc = new MessageChannel();
    this.mc.port1.onmessage = e => this.fast(e.data);
    this.raf = t => this.tick(t);
    requestAnimationFrame(this.raf);
    this.bgStart();
  },
  /** a hidden tab (the window minimised) gets no refreshes, so no frames: the game stood still, and a round
      that started meanwhile never had your body in it for the others (their report, 2026-12-14). A worker's
      clock keeps it going then, 20 frames a second, nothing drawn (Game.frame). (A worker's timers aren't
      held back in a hidden tab as the page's own are; without workers, the page's) */
  bgStart() {
    const go = () => { if (document.hidden) this.run(performance.now()); };
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50);'], { type: 'text/javascript' })));
      w.onmessage = go;
      w.onerror = () => { w.terminate(); setInterval(go, 50); };
      this.bgw = w;
    } catch (e) { setInterval(go, 50); }
  },
  cap() { return Settings.data.fpsCap | 0; },
  /** a Max FPS above the screen's rate (never in a hidden tab: those stop drawing) */
  unlocked(cap) { return cap > this.hz + 2 && !document.hidden; },
  /** frames above the screen's rate: evenly spaced at the cap, between refreshes */
  fast(gen) {
    if (!this.fastOn || gen !== this.gen) return;                  // (a chain from before a restart)
    const cap = this.cap();
    if (!this.unlocked(cap)) { this.fastOn = false; return; }   // back on the refresh (tick keeps going)
    const iv = 1000 / cap;
    let now = performance.now();
    if (now >= this.due - 0.25) {
      this.due += iv;
      if (this.due < now - iv) this.due = now + iv;               // fell behind (a stall): start over
      this.run(now);
      now = performance.now();
    }
    // a timer for the long part of the wait, then a message loop for the last few ms (timers alone
    // are too coarse for a 4 ms frame)
    const wait = this.due - now;
    if (wait > 6) setTimeout(() => this.fast(gen), wait - 4);
    else this.mc.port2.postMessage(gen);
  },
  run(now) {
    this.last = now;
    try { this.fn(now); } catch (e) { console.error(e); }
  },
  tick(now) {
    requestAnimationFrame(this.raf);
    // the screen's rate, kept up to date (a window dragged to another monitor): a low
    // percentile of the gaps between refreshes, so slow frames don't count
    const gap = now - this.prevTick;
    this.prevTick = now;
    if (gap > 2 && gap < 60 && this.gaps.push(gap) >= 40) {
      this.gaps.sort((a, b) => a - b);
      this.hz = Math.round(1000 / this.gaps[8]) || 60;
      this.gaps.length = 0;
    }
    const cap = this.cap();
    if (this.unlocked(cap)) {
      if (!this.fastOn) { this.fastOn = true; this.gen = (this.gen || 0) + 1; this.due = performance.now(); this.mc.port2.postMessage(this.gen); }
      return;
    }
    this.fastOn = false;
    if (cap > 0 && cap < this.hz - 2) {
      if (now < this.due - 500 / this.hz) return;         // not due yet (half a refresh of slack)
      this.due += 1000 / cap;
      if (this.due < now - 1000 / cap) this.due = now + 1000 / cap;   // fell behind (a stall): start over
    }
    this.run(now);
  },
  measure() {
    return new Promise(res => {
      const d = [];
      let prev = 0;
      const step = t => {
        if (prev) d.push(t - prev);
        prev = t;
        if (d.length < 24) requestAnimationFrame(step);
        else { d.sort((a, b) => a - b); this.hz = Math.round(1000 / d[12]) || 60; res(this.hz); }
      };
      requestAnimationFrame(step);
      setTimeout(() => res(this.hz), 1500);
    });
  }
};

/* the start screen: the title's letters pop in, it flashes, and it stays up a moment before the
   game (or the log in) appears, as Roblox games' start screens do (their ask, 2026-12-08). The
   game gets ready behind it meanwhile; a slow load keeps it up longer. ?autostart (tests) skips the wait */
const LOGO_MS = 3400;

const Boot = {
  /** the bar under the title (0-1) */
  progress(k, ms) { const b = $('load-bar'); if (b) { b.style.transitionDuration = (ms || 300) + 'ms'; b.style.setProperty('--p', k); } },
  async start() {
    StudioPage.init();                    // (the Map Studio's own page, the website's: studiopage.js)
    const t0 = performance.now(), auto = new URLSearchParams(location.search).has('autostart');
    try {
      // the title's letters pop up one after another (CSS: #loading .t span)
      $('load-title').innerHTML = [...(StudioPage.on ? 'Map Studio' : GAME_TITLE)].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : escapeHtml(ch)}</span>`).join('');
      if (!window.THREE) throw new Error('Three.js did not load (check your internet connection).');
      if (!THREE.GLTFLoader) throw new Error('GLTFLoader did not load (check your internet connection).');
      this.progress(0.15);
      await Account.init();               // (online: asks the server whether you're still logged in)
      Settings.load();
      World.init();
      Binds.init();                         // (your keys: binds.js, before anything reads one)
      Input.init($('game-canvas'));
      $('load-s').textContent = 'Unpacking models and animations…';
      this.progress(0.3);
      await Assets.init();
      this.progress(0.6);
      FX.init();
      DmgNumbers.init();
      VM.init({ skin: Settings.data.skin, shirt: Settings.data.shirt, pants: Settings.data.pants });
      Chat.init();
      G.player = new Agent({ name: Settings.data.name, team: 'lobby', kind: 'player', loadout: Settings.data.loadout, unarmed: true,
        colors: Avatar.of(Settings.data) });
      $('load-s').textContent = 'Building icons and maps…';
      UI.init();
      Bubbles.init();                       // (chat bubbles: bubbles.js)
      Tasks.init();
      Progress.init();
      Menus.init(); PlayMenu.init();
      Pad.init(); Mobile.init();            // (a controller, the touch buttons: pad.js, mobile.js)
      UI.keyHints(); Input.onScheme.push(() => UI.keyHints());
      Social.init();
      Admin.init();
      Party.init(); Profile.init();         // (parties, a player's small profile: party.js, profile.js)
      GameMenu.init();                      // (the Esc menu: gamemenu.js)
      Inst.init();                          // (the maps' ProximityPrompts: a tap on the prompt, on a phone. instances.js)
      RbxGame.init();                       // (the maps' scripts: the keys, the mouse, fingers: rbx_game.js)
      MapStore.init(); Studio.init();       // (maps made in the Map Studio, and the Studio: mapstore.js, studio.js)
      Lobby.enter();
      World.prewarm();
      addEventListener('pointerdown', () => Sfx.init());
      addEventListener('keydown', () => Sfx.init(), { once: true });
      await Loop.measure();
      UI.refreshSettings();
      // the game runs behind the title from here (its first frames' hitches stay hidden); nothing
      // takes your keys until it's gone
      G.uiOpen = 'boot';
      Loop.start(t => this.frame(t));
      G.last = performance.now();
      $('load-s').textContent = '';
      const wait = auto || StudioPage.on ? 0 : Math.max(0, LOGO_MS - (performance.now() - t0));
      this.progress(1, Math.max(300, wait));
      if (wait) await new Promise(r => setTimeout(r, wait));
      $('loading').classList.add('out');          // fades away (0.45 s), the title grows a little as it goes
      setTimeout(() => $('loading').classList.add('hidden'), 470);
      G.uiOpen = null;
      if (StudioPage.on) StudioPage.start();          // (no game on the Studio's page: straight to the map)
      else if (Account.user || auto) this.welcome();
      else this.showAuth();
      window.__ready = true;
    } catch (e) {
      console.error(e);
      $('load-err').textContent = 'Could not start: ' + (e && e.message ? e.message : e);
    }
  },

  // ------------------------------------------------------------ log in / sign up
  showAuth() {
    G.uiOpen = 'auth';
    Input.unlock();
    const ov = $('auth');
    ov.classList.remove('hidden');
    const show = which => {
      $('au-login').classList.toggle('hidden', which !== 'login');
      $('au-signup').classList.toggle('hidden', which !== 'signup');
      $('au-err').textContent = '';
      const f = $(which === 'login' ? 'li-user' : 'su-user');
      setTimeout(() => f.focus(), 30);
    };
    show(Account.knownHere() ? 'login' : 'signup');
    if (!$('li-user').value) $('li-user').value = Account.lastName();
    $('au-note').textContent = Account.server
      ? 'Your account is kept on the game server: log in from any computer or browser. Passwords are stored only as a salted hash.'
      : 'Accounts are saved in this browser on this computer. Passwords are stored only as a salted hash.';
    $('au-to-signup').onclick = e => { e.preventDefault(); show('signup'); };
    $('au-to-login').onclick = e => { e.preventDefault(); show('login'); };
    const busy = on => document.querySelectorAll('#auth .btn').forEach(b => { b.disabled = on; b.style.opacity = on ? 0.6 : 1; });
    $('au-login').onsubmit = async e => {
      e.preventDefault();
      busy(true);
      const err = await Account.logIn($('li-user').value, $('li-pass').value, $('li-remember').checked);
      busy(false);
      if (err) { $('au-err').textContent = err; return; }
      this.afterAuth();
    };
    $('au-signup').onsubmit = async e => {
      e.preventDefault();
      busy(true);
      const err = await Account.signUp($('su-user').value, $('su-dn').value, $('su-pass').value, $('su-pass2').value, $('su-remember').checked);
      busy(false);
      if (err) { $('au-err').textContent = err; return; }
      this.afterAuth(true);
    };
    $('au-guest').onclick = e => { e.preventDefault(); $('auth').classList.add('hidden'); G.uiOpen = null; this.welcome(); };
  },
  afterAuth(isNew) {
    $('auth').classList.add('hidden');
    G.uiOpen = null;
    $('li-pass').value = ''; $('su-pass').value = ''; $('su-pass2').value = ''; $('su-dn').value = '';
    this.reloadAccount();
    this.welcome(isNew);
  },
  /** re-read the save for whoever is logged in now and apply it */
  reloadAccount() {
    Settings.load();
    const p = G.player, d = Settings.data;
    p.name = d.name;
    p.colors = Avatar.of(d);
    Assets.colorRig(p.rig, p.colors);
    VM.setColors(p.colors);
    p.loadout = d.loadout.slice();
    World.applyQuality();
    UI.refreshSettings(); UI.renderAccount();
    Lobby.refreshStats();
    Tasks.refresh();
    Net.sendMe();
  },
  welcome(isNew) {
    Sfx.init();
    UI.renderAccount();
    const who = Account.user ? Account.shownName() : Settings.data.name, uid = Account.user && Account.user.id;
    Chat.system(isNew ? `Account created. Welcome, ${who}!${uid ? ` Your User ID is ${uid}.` : ''}` : `Welcome, ${who}!`);
    Chat.system('Press PLAY or stand on a team pad to queue, or walk into the Shooting Range portal.');
    Net.start();                        // opened from the game server: go online
    Net.auth();                         // (logged in since you connected: your friends see you now)
    Social.start();                     // your friends, gifts waiting, your pictures for the website
    Account.ready();                    // (what you bought with real money; a newer save goes up)
    Menus.maybeLogin();                 // today's login reward, once a day
  },

  // ------------------------------------------------------------ one frame
  frame(now) {
    let dt = (now - G.last) / 1000;
    G.last = now;
    if (!(dt > 0)) dt = 0.001;
    const shown = !document.hidden;     // (hidden: Loop.bgStart's frames, which draw nothing)
    if (shown) World.adaptResolution(Math.min(dt, 0.1));
    dt = Math.min(dt, 0.05);
    if (G.testTimeScale !== undefined) dt *= G.testTimeScale;
    G.dt = dt; G.t += dt; G.frame++;
    Pad.poll(dt); Mobile.update(dt);    // (a controller's state, the touch buttons: into Input before anything reads it)
    Net.update(dt);                     // online: send yours, place the others (before the lobby animates them)
    if (G.state === 'lobby') {
      if (G.uiOpen === 'vote' && Match.vote) Match.updateVote(dt);
      Lobby.update(dt);
    } else if (G.state === 'range') Range.update(dt);
    else if (G.state === 'match') Match.update(dt);
    else if (G.state === 'spec') Spec.update(dt);          // watching someone's match from the lobby
    else if (G.state === 'studio') Studio.update(dt);      // the Map Studio (studio.js)
    Physics.update(dt);                 // (parts that aren't Anchored fall and get pushed: physics.js)
    RbxGame.frame(dt);                  // (the map's scripts, once everything's where it is this frame: rbx_game.js)
    FFA.frame(dt);                      // (the FFA server: its lobby's panel, the made-up one's clock offline: ffa.js)
    FX.update(dt);
    Net.flush();                        // online: this frame's hits (shots above, grenades in FX) go out
    DmgNumbers.update(dt);
    const p = G.player;
    // (out of the round, or watching someone's match, through their eyes: their arms;
    // Match.spectateCamera, Spec.update)
    const w = VM.owner() !== p ? VM.owner() : null;
    const showVM = RbxGame.ownCam ? false : w ? !w.unarmed && !VM.scoped() : p.alive && G.cam.mode === 'fp' && !p.unarmed && !VM.scoped();     // (ownCam: a script has the camera)
    if (showVM || VM.scoped()) VM.update(dt, w || p, w ? (w.ads > 0.5 ? 1 : 0) : (PlayerCtl.adsHeld ? 1 : 0), w ? Match.watchLook : null);
    UI.update(dt);
    Tasks.update(dt);
    Progress.update(dt);
    Charms.update(dt);                 // (charms swing; a box being opened: unbox.js)
    Unbox.update(dt);
    Menus.update(dt);
    Profile.update(); Party.update();
    Armory.update(dt);
    Chat.update();
    World.updateSun(p.alive ? p.pos : World.camera.position, dt);
    Inst.frame(World.camera);           // (a BillboardGui further off than its Max Distance: not drawn. instances.js)
    if (shown && !Armory.hidesWorld()) World.render(showVM);     // (the Weapons menu shows a still of it instead)
    Input.endFrame();
  }
};

addEventListener('load', () => Boot.start());
