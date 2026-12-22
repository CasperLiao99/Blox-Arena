/* =====================================================================
   player.js — local player input, movement intent and the camera.

   Lobby: third person only. Hold the right mouse button to turn the
   camera (the cursor stays frozen in place while you drag), wheel zooms.
   Range / matches: first person; the mouse is locked and always turns.
   Turning speed is worked out as Roblox's camera does it (below: 0.4
   degrees per count of the mouse at sensitivity 1, vertical 77% of that).
   ===================================================================== */
'use strict';

/* Mouse turning, worked out the way Roblox does it (their ask, 2026-12-14: "calculate the camera sensitivity
   the same way as roblox"). Roblox's camera script (PlayerModule, CameraInput: ROTATION_SPEED_MOUSE =
   Vector2.new(1, 0.77) * math.rad(0.5)) turns the view 0.5 degrees per unit of the engine's mouse delta, 77%
   of that up and down, and never reads Camera Sensitivity itself: the engine scales the delta by it. Measured,
   Roblox turns 0.398-0.402 degrees per count of the mouse at Camera Sensitivity 1 (community measurements:
   360 degrees in about 900 counts), so the engine hands the script 0.8 of a unit per count. A count: raw mouse
   input where the browser has it (Input.lock), with no Windows pointer speed or acceleration. Touch swipes and
   the sticks are worked out in units of delta (mobile.js MOB_LOOK, pad.js PAD_TURN), and stay as they were */
const ROBLOX_RAD_PER_PX = Math.PI / 360;   // 0.5 degrees per unit of delta
const ROBLOX_MOUSE_DELTA = 0.8;            // units of delta per count of the mouse, at sensitivity 1
const PITCH_LIMIT = 1.396;                 // 80 degrees, like Roblox: the third-person cameras (any lower and they go under the floor)
const FP_PITCH_LIMIT = Math.PI / 2 - 1e-4;  // first person: straight up and straight down, 180 degrees end to end (their ask, 2026-12-14)
/* third person in a fight (touch only, the eye button; their ask 2026-12-11): over the right shoulder, as
   Roblox's shift lock but further out (Roblox's 1.75 studs left the rifle hidden behind your own arm) and
   a little above the head, nearer than Roblox's default distance (in units: 1 unit = 2 studs) */
const TPF = { dist: 5.2, side: 1.4, up: 0.45 };

const PlayerCtl = {
  eyeHeight: STAND_EYE, stepOff: 0, SLIDE_ROLL: 0.12,
  recoilPitch: 0, recoilYaw: 0, shakeAmt: 0, fovNow: 70, adsHeld: false,
  recoilBack: 0, shotT: 9, shP: 0, shY: 0,
  watchA: null,                              // the lobby player you're watching (social.js), or null
  aimPoint: new THREE.Vector3(),
  _dir: new THREE.Vector3(), _o: new THREE.Vector3(), _r: new THREE.Vector3(), _f: new THREE.Vector3(), _b: new THREE.Vector3(),
  _t: new THREE.Vector3(), _tc: new THREE.Vector3(), _tb: new THREE.Vector3(), _tr: new THREE.Vector3(), _ao: new THREE.Vector3(),
  tpFight: false, aimWant: false,
  ray: new THREE.Raycaster(),

  /** lobby: third person; range / match: first person, except while emoting (Y), when the
      camera swings out so you can see yourself dance, like Rivals, and on the end screen (no
      first-person arms: match.js points the camera at the winner) */
  mode() {
    const p = G.player;
    this.tpFight = false;
    // (the lobby: third person, unless an admin's given themselves weapons there: admin.js)
    if ((G.state === 'lobby' && (!p || p.unarmed)) || (G.state === 'match' && Match.phase === 'results') || (p && p.emote && p.alive)) return 'tp';
    // touch, the eye button: third person in the range and matches too. Aiming goes first person while it's
    // held (aimWant: the button, not the sniper's bolt), so sights and scopes work as ever
    if (Input.scheme === 'touch' && Settings.data.touchView === 'third' && (G.state === 'range' || G.state === 'match') && p && p.alive && !this.aimWant) { this.tpFight = true; return 'tp'; }
    return 'fp';
  },

  addRecoil(def) {
    const k = def.recoil || 0.01;
    const steady = 1 - G.player.ads * 0.7;        // aiming down sights keeps the gun on target
    this.recoilPitch += k * (0.8 + Math.random() * 0.4) * steady;
    this.recoilYaw += (Math.random() - 0.5) * k * 0.6 * steady;
    this.shotT = 0;
  },
  shake(a) { if (Settings.data.cameraShake) this.shakeAmt = Math.max(this.shakeAmt, a); },
  /** camera impact: a springy look-only kick (aim is not moved). pitch up +, roll +;
      dur is roughly how long it takes to settle. Turned off with the Camera shake setting. */
  imP: 0, imR: 0, imVP: 0, imVR: 0, imK: 260,
  impact(pitch, roll, dur) {
    if (!Settings.data.cameraShake) return;
    this.imK = Math.pow(2.6 / (dur || 0.12), 2);
    const w = Math.sqrt(this.imK) * 2.2 * (1 - (G.player ? G.player.ads : 0) * 0.75);   // aiming: steadier
    this.imVP += pitch * w; this.imVR += roll * w;
  },
  stepImpact(dt) {
    const k = this.imK, c = 2 * Math.sqrt(k) * 0.55;
    for (let i = 0, n = Math.ceil(dt / 0.004), h = dt / n; i < n; i++) {
      this.imVP += (-k * this.imP - c * this.imVP) * h; this.imP += this.imVP * h;
      this.imVR += (-k * this.imR - c * this.imVR) * h; this.imR += this.imVR * h;
    }
  },

  update(dt) {
    const p = G.player, c = G.cam;
    if (!p) return;
    const mode = this.mode();
    if (c.mode !== mode) { c.mode = mode; if (mode === 'tp' && G.state === 'lobby') Input.unlock(); if (this.tpFight) c.colDist = Math.min(c.colDist, 1.2); }
    const fpLike = mode === 'fp' || this.tpFight;        // (a fight: first person, or third with the eye button)
    const typing = Chat.isTyping() || !!G.uiOpen;
    // (the weapon picker kept open into a fight: you can walk, jump, slide and crouch while you pick (their
    // ask, 2026-12-14); the mouse is the picker's, so no looking or shooting)
    const pickWalk = G.uiOpen === 'picker' && G.state === 'match' && Match.phase === 'fight' && !Chat.isTyping();
    // before the round starts (picking, the countdown): weapons stay down. Switching and
    // inspecting still work; no shooting, aiming, stabbing, throwing or reloading
    const hold = G.state === 'match' && Match.holdFire();
    // ---- look (fp: whenever locked; tp: only while right-dragging, which also locks; a touch
    // screen: a finger dragging, touch.js). Aiming turns slower (While Aiming, While Scoped), each
    // way has its own share and can be turned round (Settings: Horizontal, Vertical, Invert)
    const touchLook = Input.look.x !== 0 || Input.look.y !== 0;
    if (!typing && (Input.locked || touchLook)) {
      const S = Settings.data;
      // (turning slows as much as the view zooms: Gameplay Effects, Settings)
      const adsK = p.weapon.scope ? lerp(1, lerp(1, p.weapon.adsFov, S.fovScoped) * S.scopedSens, p.ads) : lerp(1, lerp(1, 0.65, S.fovNonScoped) * S.aimSens, p.ads);
      // (on an enemy with the touch buttons or a controller: their turning slows a little, aim assist: assist.js)
      const fr = Input.scheme !== 'mkb' ? Assist.fr : 1;
      const mk = Input.locked ? S.sens * ROBLOX_MOUSE_DELTA : 0;
      const yawPx = Input.mouse.dx * mk + Input.look.x * fr, pitchPx = Input.mouse.dy * mk + Input.look.y * fr;
      c.yaw -= yawPx * ROBLOX_RAD_PER_PX * adsK * S.sensX * (S.invertX ? -1 : 1);
      const down = pitchPx * ROBLOX_RAD_PER_PX * adsK * 0.77 * S.sensY * (S.invertY ? -1 : 1);
      const L = this.pitchLimit();
      c.pitch = clamp(c.pitch - down, -L, L);
      if (down > 0) this.recoilBack = Math.max(0, this.recoilBack - down);   // (you pulled it down yourself)
    }
    // aim assist (the touch buttons, a controller): drawn toward the enemy in the cone
    const eye = this._eye || (this._eye = new THREE.Vector3());
    eye.set(p.pos.x, p.pos.y + this.eyeHeight, p.pos.z);
    // (third person: from the camera, whose middle the crosshair is)
    const from = this.tpFight ? this.tpCamera(this._tc) : eye;
    if (!typing) Assist.look(dt, p, c, from, touchLook || !!(Input.stick.x || Input.stick.y) || Input.mouse.lmb || this.adsHeld);
    // recoil: each shot lifts the view (and the aim with it). Once you stop shooting it comes back
    // down by what the shots lifted it, less what you pulled down yourself: you end up back on what
    // you were aiming at, as in Rivals
    const rp = this.recoilPitch * Math.min(1, dt * 18), ry = this.recoilYaw * Math.min(1, dt * 18);
    const was = c.pitch;
    const PL = this.pitchLimit();
    c.pitch = clamp(c.pitch + rp, -PL, PL); c.yaw += ry;
    this.recoilBack += c.pitch - was;
    this.recoilPitch -= rp; this.recoilYaw -= ry;
    this.shotT += dt;
    if (!p.alive) this.recoilBack = this.recoilPitch = this.recoilYaw = 0;
    else if (this.shotT > 0.15 && this.recoilBack > 0) {
      const back = Math.min(this.recoilBack, this.recoilBack * Math.min(1, dt * 9) + dt * 0.01);
      c.pitch = clamp(c.pitch - back, -PL, PL); this.recoilBack -= back;
    }
    // ---- wheel: zoom in the lobby, weapon cycle in first person (and Equip Next / Previous Weapon, Hotkeys)
    this.keyWheel = fpLike && (Input.pressed('Act:next') || Input.pressed('Act:prev'));
    if (fpLike) Input.mouse.wheel += (Input.pressed('Act:next') ? 1 : 0) - (Input.pressed('Act:prev') ? 1 : 0);
    if (!typing && Input.mouse.wheel !== 0) {
      if (!fpLike) {
        c.targetDist = clamp(c.targetDist * Math.pow(1.2, Input.mouse.wheel), 2.5, 20);
      } else if (p.alive && !p.unarmed && !p.nadeState && (Settings.data.scrollEquip !== false || this.keyWheel)) {     // (Scroll Equip, Settings)
        const n = Math.max(1, p.loadout.length), s = ((p.slot + Input.mouse.wheel) % n + n) % n;   // (the utility slot too, recharging or not)
        if (s !== p.slot) p.equip(s);
      }
    }
    // (two fingers pinching on a touch screen: closer or further, where the wheel would: mobile.js)
    if (Input.zoom !== 1 && !fpLike) c.targetDist = clamp(c.targetDist * Input.zoom, 2.5, 20);
    // ---- move intent (relative to the camera)
    const f = this._f.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    const r = this._r.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    p.wish.set(0, 0, 0);
    if ((!typing || pickWalk) && p.alive) {
      if (Input.down('KeyW') || Input.down('ArrowUp')) p.wish.add(f);
      if (Input.down('KeyS') || Input.down('ArrowDown')) p.wish.sub(f);
      if (Input.down('KeyD') || Input.down('ArrowRight')) p.wish.add(r);
      if (Input.down('KeyA') || Input.down('ArrowLeft')) p.wish.sub(r);
      if (Input.stick.x || Input.stick.y) p.wish.addScaledVector(f, Input.stick.y).addScaledVector(r, Input.stick.x);    // (a stick, the touch joystick)
      if (p.wish.lengthSq() > 0) p.wish.normalize();
      if (Input.pressed('Space')) p.jump(true);
      else if (Input.down('Space')) p.jump(false);          // hold Space: hop again on every landing
      // watching someone in the lobby (the player card's Spectate): moving or jumping ends it
      if (this.watchA) Social.watchCheck(p.wish.lengthSq() > 0 || Input.down('Space'));
      // Shift: standing still too, toward where you face (first person the camera, third person the body)
      if (Input.pressed('ShiftLeft') || Input.pressed('ShiftRight')) p.trySlide(fpLike ? c.yaw : p.bodyYaw);
      const S = Settings.data;
      const crouchPress = Input.pressed('KeyC') || Input.pressed('ControlLeft');
      if (S.easySlide && crouchPress && p.trySlide()) this.crouchToggled = false;
      let crouch;
      if (S.toggleCrouch) { if (crouchPress && !p.sliding) this.crouchToggled = !this.crouchToggled; crouch = !!this.crouchToggled; }
      else crouch = Input.down('KeyC') || Input.down('ControlLeft');
      p.wantCrouch = crouch;
      p.setCrouch(crouch);
      // Y: emote (dance) on the spot; moving (in character.js), clicking or Y again stops it
      if (Input.pressed('KeyY') && p.grounded && !p.nadeState) p.emote = p.emote ? null : 'dance';
      else if (p.emote && G.state !== 'lobby' && (Input.mouse.lmbPressed || Input.mouse.rmbPressed)) p.emote = null;
      if (!p.unarmed) {
        // (Easy Quick Attack, Settings: the melee's key, from another weapon, is a quick melee)
        // (1-4, and 5-9 for an admin's spawned weapons: admin.js)
        const ms = p.slotOf(2);
        for (let i = 0; i < Math.min(9, p.loadout.length); i++) if (Input.pressed('Digit' + (i + 1))) {
          if (i === ms && p.slot !== ms && Settings.data.easyQuick && !hold) p.quickMelee(lookDir(c.yaw, c.pitch, this._dir));
          else p.choose(i);
        }
        if (Input.pressed('KeyQ')) p.quickSwitch();
        if (Input.pressed('KeyV')) p.inspect();
        if (!hold) {
          if (Input.pressed('KeyR')) p.reload();
          if (Input.pressed('KeyF')) p.quickMelee(lookDir(c.yaw, c.pitch, this._dir));
          if (Input.pressed('KeyG')) p.quickUtil();
        }
      }
    }
    // ---- grenade: keep cooking while the button that started it is held
    if (p.nadeState === 'pull' || p.nadeState === 'cocked') {
      p.nadeHeld = !typing && (p.nadeQuick ? Input.down('KeyG') : Input.mouse.lmb);
    }
    // ---- aim down sights / knife stab on the right button (first person)
    const fpLook = fpLike && (Input.locked || Input.scheme !== 'mkb') && !typing;     // (touch and a controller: no mouse to lock)
    // (the Bow's right button draws it instead, below; the Daggers have no aim)
    const canAim = p.alive && !p.unarmed && !p.weapon.melee && !p.weapon.throwable && !p.weapon.charge && !p.weapon.noAds && !p.nadeState && !hold;
    if (Settings.data.toggleAim) {
      if (fpLook && Input.mouse.rmbPressed) this.aimToggled = !this.aimToggled;
      if (!canAim || this.lastAimSlot !== p.slot) this.aimToggled = false;
      this.lastAimSlot = p.slot;
      this.adsHeld = fpLook && canAim && !!this.aimToggled;
    } else this.adsHeld = fpLook && Input.mouse.rmb && canAim;
    this.aimWant = this.adsHeld;                             // (the button: third person goes first person for it)
    // scoped guns (sniper) drop out of the scope while they can't fire (bolt cycling after a
    // shot); holding right-click scopes back in once the next shot is ready. An empty one's trigger works no bolt: it stays
    // in the scope (their ask, 2026-12-22: "if the sniper dont have any ammo it still should be able to scope")
    const boltDown = p.weapon.scope && p.fireCd > 0.05 && !p.dry;
    if (boltDown) this.adsHeld = false;
    const aimNow = this.adsHeld && p.reloadT <= 0;
    if (aimNow !== !!this.aimWas) { this.aimWas = aimNow; if (p.alive) Sfx.play(aimNow ? 'aimIn' : 'aimOut', 0.8); }
    p.ads = damp(p.ads, this.adsHeld && p.reloadT <= 0 ? 1 : 0, 16, dt);
    if (fpLook && Input.mouse.rmbPressed && p.alive && !hold && p.weapon.cls === 'knife') p.heavyMelee(lookDir(c.yaw, c.pitch, this._dir));
    // ---- the Bow: held, the right button draws it, charging the shot (100% -> 125% -> 150% -> 200%).
    // Letting go of the button looses it, charged as far as it got (their ask, 2026-12-14: "right click
    // release to shoot out the charged arrow"); so does a left click while it's drawn. Only the button does:
    // a switch, a quick action, a menu or going down still lets it down unshot. It draws again by itself once
    // the next arrow's on, while the button's still held (Toggle Aim: a click starts drawing, the next looses)
    if (p.weapon.charge) {
      const toggle = !!Settings.data.toggleAim;
      if (toggle) {
        if (fpLook && Input.mouse.rmbPressed) this.drawToggled = !this.drawToggled;
        if (!p.alive || this.lastDrawSlot !== p.slot) this.drawToggled = false;
      }
      const can = fpLook && p.alive && !hold, btn = toggle ? !!this.drawToggled : Input.mouse.rmb;
      if (can && !btn && p.drawing && this.lastDrawSlot === p.slot) this.fire(false);
      p.setDraw(can && btn);
    } else this.drawToggled = false;
    this.lastDrawSlot = p.slot;
    // ---- body facing
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (fpLike) p.bodyYaw = lerpAngle(p.bodyYaw, c.yaw, Math.min(1, dt * 20));
    else if (p.sliding) p.bodyYaw = lerpAngle(p.bodyYaw, Math.atan2(-p.slideDir.x, -p.slideDir.z), Math.min(1, dt * 14));
    else if (hs > 0.6) p.bodyYaw = lerpAngle(p.bodyYaw, Math.atan2(-p.vel.x, -p.vel.z), Math.min(1, dt * 12));
    p.yaw = c.yaw; p.pitch = c.pitch;
    // ---- fire
    if (fpLook && p.alive && !p.unarmed && !hold) {
      if (Input.mouse.lmbPressed) this.fire(false);
      else if (Input.mouse.lmb && p.weapon.auto) this.fire(true);
      // auto shoot (the touch buttons, a controller; assist.js): an enemy under the crosshair long enough
      else if (!Input.mouse.lmb && Assist.autoFire(dt, p, from, lookDir(G.cam.yaw + this.shY, G.cam.pitch + this.imP + this.shP, this._adir || (this._adir = new THREE.Vector3())))) {
        this.fire(!!p.weapon.auto && this.autoWas); this.autoWas = true;
      } else this.autoWas = false;
    } else { this.autoWas = false; Assist.onT = 0; }
  },

  /** a shot goes exactly where the screen's middle (the crosshair, the sights) is looking: with the
      shot's own kick of the view in it, and any shake. (Without them a spray landed under the
      crosshair, by as much as the view was kicked up.) */
  fire(held) {
    const p = G.player, eye = this._o, d = this._dir;
    this.aimNow(eye, d);
    p.tryFire(eye, d, held);
  },
  /** where a shot fired now goes: from your eye, along the middle of the screen (eye, d: filled in) */
  aimNow(eye, d) {
    const p = G.player;
    lookDir(G.cam.yaw + this.shY, G.cam.pitch + this.imP + this.shP, d);
    eye.set(p.pos.x, p.pos.y + this.eyeHeight, p.pos.z);
    if (this.tpFight) this.aimAtCrosshair(eye, d);
  },
  /** third person: the shot leaves your eye for what the crosshair is on (the first enemy or wall on the
      camera's line, from level with you on), so it lands under the crosshair as it does in first person */
  aimAtCrosshair(eye, d) {
    const p = G.player, o = this.tpCamera(this._ao);
    o.addScaledVector(d, Math.max(0, this._t.copy(eye).sub(o).dot(d)));
    const reach = p.weapon.range || 300, h = Combat.hitscan(p, o, d, reach);
    const t = this._t.copy(o).addScaledVector(d, Math.min(h.dist, reach)).sub(eye);
    if (t.lengthSq() > 0.04) d.copy(t.normalize());
  },
  /** how far up and down you can look: first person all the way, third person (the lobby's, the touch
      shoulder camera) Roblox's 80 degrees */
  pitchLimit() { return G.cam.mode === 'fp' && !this.tpFight ? FP_PITCH_LIMIT : PITCH_LIMIT; },
  /** third person in a fight: the camera's spot, over your right shoulder (pulled in by a wall: colDist) */
  tpCamera(out) {
    const c = G.cam;
    return this.tpFocus(out).addScaledVector(lookDir(c.yaw, c.pitch, this._tb), -c.colDist);
  },
  tpFocus(out) {
    const p = G.player, c = G.cam, r = this._tr.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    out.set(p.pos.x, p.pos.y + this.eyeHeight + TPF.up + this.stepOff, p.pos.z);
    const side = World.raycast(out, r, TPF.side + 0.3, true);
    return out.addScaledVector(r, Math.max(0, Math.min(TPF.side, side - 0.3)));
  },

  placeCamera(dt) {
    const p = G.player, c = G.cam, cam = World.camera;
    let eye = STAND_EYE;
    if (p.sliding) eye = SLIDE_EYE; else if (p.crouching) eye = CROUCH_EYE;
    // crouching, sliding and standing up: fast and smooth (their ask, 2026-12-09, after a Rivals
    // clip where each one is over in about 0.1 s with no slow drift at the end; it was an easing
    // that took a third of a second to settle). Crouch spam carries on from where the eye is going
    this.eyeSpring = this.eyeSpring || { v: 0 };
    this.eyeHeight = spring(this.eyeHeight, eye, this.eyeSpring, 0.045, dt);
    // slide tilt (about 7 degrees, like the Rivals clip) eases in and out; the crosshair turns
    // with it (UI reads slideRoll). Strafing leans the view a little into the move.
    this.slideRoll = damp(this.slideRoll || 0, p.sliding ? this.SLIDE_ROLL : 0, 7, dt);
    const side = p.alive && !p.sliding ? (p.vel.x * Math.cos(c.yaw) - p.vel.z * Math.sin(c.yaw)) / RUN_SPEED : 0;
    this.strafeRoll = damp(this.strafeRoll || 0, -clamp(side, -1, 1) * 0.022, 8, dt);
    // stairs and ledges move the body in one frame; ease the camera over them instead
    this.stepOff = clamp(this.stepOff - p.snapDY, -1, 1);
    p.snapDY = 0;
    this.stepOff = damp(this.stepOff, 0, 16, dt);
    const shake = this.shakeAmt;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8);
    const sy = (Math.random() - 0.5) * shake * 0.05, sp = (Math.random() - 0.5) * shake * 0.05;
    this.shY = c.mode === 'fp' || this.tpFight ? sy : 0; this.shP = c.mode === 'fp' || this.tpFight ? sp : 0;     // (fire() aims with them)
    cam.rotation.order = 'YXZ';
    // (back from first person, looking straight up or down: into the third-person camera's range)
    const PL = this.pitchLimit();
    if (Math.abs(c.pitch) > PL) c.pitch = clamp(c.pitch, -PL, PL);
    if (c.mode === 'fp') {
      cam.position.set(p.pos.x, p.pos.y + this.eyeHeight + this.stepOff, p.pos.z);
      this.stepImpact(dt);
      // (a shake or a landing never tips it over the top: straight up or down is as far as it goes)
      cam.rotation.set(clamp(c.pitch + sp + this.imP, -Math.PI / 2, Math.PI / 2), c.yaw + sy, this.slideRoll + this.strafeRoll + this.imR);
    } else {
      // Roblox-style follow camera: orbit the head, pull in instantly when a wall is in
      // the way, ease back out once it is clear (no popping). A fight in third person (touch, the eye
      // button): over the right shoulder at its own distance, kicked and shaken as first person is
      const fight = this.tpFight;
      c.dist = damp(c.dist, c.targetDist, 12, dt);
      // (watching someone in the lobby: the camera goes round them instead, as you'd go round yourself)
      if (this.watchA) Social.watchCheck(false);
      const wa = this.watchA, focus = fight ? this.tpFocus(this._b) : wa ? this._b.set(wa.pos.x, wa.pos.y + 2.25, wa.pos.z) : this._b.set(p.pos.x, p.pos.y + 2.25 + this.stepOff, p.pos.z);
      const dist = fight ? TPF.dist : c.dist;
      const back = lookDir(c.yaw, c.pitch, this._dir).negate();
      const hit = World.raycast(focus, back, dist + 0.3, true);
      const want = Math.max(0.6, Math.min(dist, hit - 0.3));
      if (want < c.colDist) c.colDist = want;
      else c.colDist = damp(c.colDist, want, 6, dt);
      cam.position.copy(focus).addScaledVector(back, c.colDist);
      if (fight) { this.stepImpact(dt); cam.rotation.set(c.pitch + sp + this.imP, c.yaw + sy, this.imR); }
      else cam.rotation.set(c.pitch + sp, c.yaw + sy, 0);
    }
    const def = p.weapon;
    const baseFov = Settings.data.fov;
    // (Gameplay Effects, Settings: how far aiming zooms, scoped or not)
    const adsFov = def.adsFov ? baseFov * lerp(1, def.adsFov, def.scope ? Settings.data.fovScoped : Settings.data.fovNonScoped) : baseFov;
    const hs = Math.hypot(p.vel.x, p.vel.z);
    // the view widens with speed (slides, slide jumps, blasts), as in the Rivals clip
    const runKick = Settings.data.fovEffects && p.ads < 0.1 ? clamp((hs - 11) * 1.2, 0, 14) : 0;
    const target = lerp(baseFov, adsFov, p.ads) + runKick;
    this.fovNow = damp(this.fovNow, target, 16, dt);
    if (Math.abs(cam.fov - this.fovNow) > 0.01) { cam.fov = this.fovNow; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  },

  /** the local body hides when the camera is inside it (first person, or zoomed right in); not when a map's script has the camera */
  showBody() { return !!this.watchA || RbxGame.ownCam || (G.cam.mode === 'tp' && G.cam.colDist > 1.1); },

  /** Quick Attack Keeping (Settings): the quick melee's key still held as it ends (F, or 3 with Easy
      Quick Attack), so the melee stays in your hand (character.js) */
  keepQuick() {
    const S = Settings.data;
    if (!S.quickKeep || Chat.isTyping() || G.uiOpen) return false;
    return Input.down('KeyF') || (!!S.easyQuick && Input.down('Digit3'));
  }
};
