/* =====================================================================
   pad.js — a controller (their ask, 2026-12-10: aim assist and auto shoot for controller players, as
   Rivals'; assist.js). The left stick moves, the right stick turns, Menu opens the settings; every
   other button does what it's bound to in Settings, Hotkeys (binds.js; the standard layout, Xbox names:
   RT shoot, LT aim, A jump, B crouch (running: a slide), X reload, Y last weapon, LB / RB the weapon
   before / after, LS Click slide, RS Click quick melee, D-pad up inspect, down quick utility, left the scoreboard,
   right emote, View change weapons). Its presses go into Input as the keys they're bound to, so the
   game reads them as it reads yours
   ===================================================================== */
'use strict';

const PAD_TURN = 520;          // the right stick all the way over: mouse pixels a second (sensitivity 1; about 260° a second)

const Pad = {
  idx: -1, was: [], on: [], cr: [], held: false,

  init() {
    addEventListener('gamepadconnected', e => { if (this.idx < 0) this.idx = e.gamepad.index; });
    addEventListener('gamepaddisconnected', e => { if (e.gamepad.index === this.idx) { this.idx = -1; this.release(); } });
  },

  /** each frame, before anything reads Input: the controller's state into it */
  poll(dt) {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = this.idx >= 0 ? list[this.idx] : null;
    if (!gp || !gp.connected) { gp = null; for (const g of list) if (g && g.connected) { gp = g; this.idx = g.index; break; } }
    if (!gp) { if (this.held) this.release(); return; }
    const S = Settings.data, dz = clamp(S.padDead, 0, 0.6), n = Math.min(gp.buttons.length, 17);
    const ax = i => { const v = gp.axes[i] || 0, a = Math.abs(v); return a < dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / (1 - dz)); };
    const btn = i => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
    const tap = i => btn(i) && !this.was[i];
    // Hotkeys waiting for a controller button: the next one pressed is it (Menu: never mind)
    if (Binds.cap && Binds.cap.w === 'p') {
      for (let i = 0; i < n; i++) if (tap(i)) { Binds.done(i === 9 ? undefined : 'Pad' + i); break; }
      this.keep(gp, btn); return;
    }
    const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
    // anything pushed or pressed: the controller's in use (Automatic)
    let any = !!(lx || ly || rx || ry);
    for (let i = 0; i < n && !any; i++) if (btn(i)) any = true;
    if (any) Input.used('pad');
    if (Input.scheme !== 'pad') { if (this.held) this.release(); this.keep(gp, btn); return; }
    // Menu: the settings, open or shut
    // Menu: the Esc menu (gamemenu.js), open or shut (Settings, open: shut); in it A, B, X and Y
    if (tap(9)) { if (G.uiOpen === 'menu') UI.toggleMenu(false); else if (G.uiOpen === 'gmenu') GameMenu.close(); else if (!G.uiOpen) GameMenu.open(); }
    else if (G.uiOpen === 'gmenu') for (let i = 0; i < 4; i++) if (tap(i)) { GameMenu.padTap(i); break; }
    // the weapons, open: B or its own button (as bound: View) closes it
    if (G.uiOpen === 'picker' && UI.picker && UI.picker.closable) {
      for (let i = 0; i < n; i++) if (tap(i) && (i === 1 || Binds.of('Pad' + i).includes(UI.picker.key))) { UI.closePicker(false); break; }
    }
    // a menu open or the chat: the controller leaves the game alone
    if (G.uiOpen || Chat.isTyping()) { if (this.held) this.release(); this.keep(gp, btn); return; }
    this.held = true;
    Input.stick.x = lx; Input.stick.y = -ly;
    // the right stick turns: finer near the middle (a curve), as far as its push
    const m = Math.min(1, Math.hypot(rx, ry)), k = m > 0 ? Math.pow(m, 1.8) / m : 0;
    Input.look.x += rx * k * PAD_TURN * S.padSens * dt;
    Input.look.y += ry * k * PAD_TURN * S.padSens * dt;
    // the buttons: what they're bound to. Crouch: running, a slide (Rivals' one button for both)
    for (let i = 0; i < n; i++) {
      if (i === 9) continue;
      const b = btn(i);
      if (b === !!this.on[i]) continue;
      this.on[i] = b;
      for (const g of Binds.of('Pad' + i)) {
        if (g !== 'KeyC') { Input.src(g, 'Pad' + i, b); continue; }
        if (b) this.cr[i] = Mobile.crouchKey();
        if (this.cr[i]) Input.src(this.cr[i], 'Pad' + i, b);
        if (!b) this.cr[i] = null;
      }
    }
    this.keep(gp, btn);
  },
  keep(gp, btn) { for (let i = 0; i < gp.buttons.length; i++) this.was[i] = btn(i); },
  /** let go of everything it held (it's put down, a menu opened, the mouse took over) */
  release() {
    this.held = false;
    Input.stick.x = Input.stick.y = 0;
    for (let i = 0; i < this.on.length; i++) {
      if (!this.on[i]) continue;
      this.on[i] = false;
      for (const g of Binds.of('Pad' + i)) Input.src(g === 'KeyC' && this.cr[i] ? this.cr[i] : g, 'Pad' + i, false);
      this.cr[i] = null;
    }
  }
};
