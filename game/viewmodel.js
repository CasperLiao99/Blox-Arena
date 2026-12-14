/* =====================================================================
   viewmodel.js — first-person arms (Blender clips + procedural sway,
   bob, recoil and aim-down-sights blending).
   ===================================================================== */
'use strict';

// aiming, these line their two sights up on the crosshair: the front post on it, and the rear notch's
// middle on the line from your eye to the post (their asks, 2026-12-09: Image #12, the rear sight had
// sat 0.016 below the line in their aim pose, blender/anim_build.py ads_place; Image #13, sideways).
// rx / fx: where the rear notch's and the front post's middles really are, sideways, in the gun's
// own units (measured from the model: the sight points, Assets.points, are on its middle line, x 0,
// but the AK's notch is centred 0.002 left of it and its post 0.0005 left. These were 0.004 and
// 0.00135 on the AK that was twice as wide: halving it (2026-12-10) left the post 4.6 px beside the
// notch's middle at 1080p, their "its not align")
const VM_SIGHTS_LEVEL = { ak: { rx: -0.002, fx: -0.0005 } };
const VM_LIGHT_T = 0.06, VM_LIGHT_I = 3.2;        // the muzzle flash's light on the gun and arms: how long, how bright
const _vfq = new THREE.Quaternion(), _vfo = new THREE.Vector3(), _vft = new THREE.Vector3(), _vfi = new THREE.Quaternion();

const VM = {
  rig: null, anim: null, holder: null, att: null, weaponId: null, flash: null, flashT: 0,
  bobT: 0, swayX: 0, swayY: 0, kick: 0, kickRot: 0, land: 0, crouchK: 0, ads: 0, adsClip: null,
  dropK: 0, upT: 0, watching: null, attFor: null,
  _q: new THREE.Quaternion(),

  init(colors) {
    this.holder = new THREE.Group();
    World.vmScene.add(this.holder);
    this.rig = Assets.makeRig('vm', colors);
    this.holder.add(this.rig.root);
    this.rig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    this.anim = new Animator(this.rig);
    this.anim.trackVisibility({ VM_L_Item: 0, VM_Mag: 1, VM_Gun: 1, VM_Pin: 1 });
    this.anim.layer('base'); this.anim.layer('ads'); this.anim.layer('act');
    // reload steps play this weapon's own files ('ak:magout' ...; audio.js SOUND_TABLE). The equip
    // sound is played by Agent.equip, so the clip's "equip" marker stays quiet (it doubled it)
    this.anim.onEvent = (name, e) => {
      if (name === 'magout' || name === 'magin' || name === 'rack' || name === 'bolt' || name === 'boltin' || name === 'pump' || name === 'shell') {
        let key = this.weaponId + ':' + name;
        if (e && e.clip && /_reload/.test(e.clip.name) && SOUND_TABLE[key + ':reload'] !== undefined) key += ':reload';
        Sfx.playTag('wpn' + this.owner().id, key, SOUND_TABLE[key] !== undefined ? 0.85 : 0.55);   // stops if it's put away
      }
    };
    this.flash = makeMuzzleFlash(0.46);                // (its flames along the barrel too: character.js)
    this.flash.userData.plume.renderOrder = 10; this.flash.userData.star.renderOrder = 11;
    // the flash's light on the gun and the arms, a moment (their ask, 2026-12-14: "better muzzle flash effect"):
    // always there, unlit, so lighting it changes no shaders; none on Low quality (World.flashLights)
    this.light = new THREE.PointLight(0xffa64a, 0, 2.6, 2);
    this.light.visible = World.flashLights();
    World.vmScene.add(this.light);
    this.lightT = 0;
  },

  setColors(colors) {
    if (!this.rig || this.owner() !== G.player) return;     // (watching someone: theirs; watch(null) puts yours back)
    Assets.colorRig(this.rig, colors);
    if (this.att && this.att.id === 'fists') Progress.applyWrap(this.att, Progress.wearOf('fists'));    // (the wrap stays on the arms)
  },

  /** whose arms these are: the one you watch in first person while you're out (Match), else yours */
  owner() { return this.watching && G.player && !G.player.alive ? this.watching : G.player; },
  of(a) { return a === this.owner(); },
  /** watch someone through their eyes (null: back to you): their colours, their gun in their wrap,
      rising in from below */
  watch(a) {
    a = a || null;
    if (a === this.watching) return;
    this.watching = a;
    const o = this.owner();
    if (!this.rig || !o) return;
    Assets.colorRig(this.rig, o.colors);
    if (o.weapon && (this.attFor !== o || this.weaponId !== o.weapon.id)) this.setWeapon(o.weapon.id, true);
    else if (this.att && this.att.id === 'fists') Progress.applyWrap(this.att, Progress.wrapFor(o, 'fists'));
    this.ads = 0;
  },

  clips() { return WEAPON_CLIPS[this.weaponId]; },
  stopAct() { this.anim.stop('act', 0.08); },

  setWeapon(id, instant) {
    if (!this.rig) return;
    detachWeapon(this.att);
    this.weaponId = id;
    this.att = attachWeapon(this.rig, id);
    if (WEAPON_DEFS[id].charge) Bow.setup(this.att);                  // (it bends as it's drawn: bow.js)
    this.attFor = this.owner();
    Progress.applyWrap(this.att, Progress.wrapFor(this.attFor, id));
    Charms.put(this.att, Progress.charmFor(this.attFor, id), true);
    for (const o of this.att.objects) o.traverse(m => { if (m.isMesh && !m.userData.charm) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; } });     // (its charm keeps its own: no shadows in first person)
    const def = WEAPON_DEFS[id];
    if (this.flash.parent) this.flash.parent.remove(this.flash);
    if (this.att.parts.body && def.mag && !def.noFlash) {             // (no flash off a bow or a dagger)
      const pts = Assets.points(def.model);
      this.flash.position.copy(pts.muzzle).add(new THREE.Vector3(0, 0, -0.06));
      this.att.parts.body.add(this.flash);
    }
    const c = this.clips();
    this.anim.play('base', c.idle, { fade: 0 });
    this.adsClip = def.model && AnimLib.get(def.model + '_ads') ? def.model + '_ads' : null;
    const L = this.anim.layer('ads');
    L.entries.length = 0;
    if (this.adsClip) this.anim.play('ads', this.adsClip, { fade: 0 });
    this.anim.layer('act').entries.length = 0;
    this.sightFix = this.adsClip && VM_SIGHTS_LEVEL[id] ? this.measureSights(def, VM_SIGHTS_LEVEL[id]) : null;
    L.weight = 0;
    if (!instant && c.equip) this.play('equip');
    // instant swaps (quick melee / quick utility and back) rise in from below instead of popping
    if (instant) this.swapK = 1;
    // back on an empty utility slot: start with the arms already down
    this.emptyK = this.attFor && this.attFor.utilEmpty() ? 1 : 0;
  },

  play(kind, arg) {
    if (!this.rig || !this.weaponId) return;
    const c = this.clips();
    const end = () => this.anim.stop('act', 0.12);
    const hold = () => {};   // keep the last frame until something else plays
    switch (kind) {
      case 'equip': this.anim.play('act', c.equip, { fade: 0, restart: true, onEnd: end }); break;
      case 'raise':   // swap back from quick melee / quick utility: setWeapon already set swapK
        break;
      case 'fire':
        // while aiming, keep the sights steady (just a kick); hip fire plays the full clip,
        // which for the shotgun / sniper also works the pump / bolt. A scoped gun always plays
        // it: the shot drops you out of the scope, and you should see the bolt worked
        // The Shotgun aimed still works its pump: its own clip, held on the sights (their ask, 2026-12-10)
        if (this.ads > 0.3 && c.adsFire) this.anim.play('act', c.adsFire, { fade: 0.02, restart: true, onEnd: end });
        else if (this.ads > 0.3 && !WEAPON_DEFS[this.weaponId].scope) { this.kick += WEAPON_DEFS[this.weaponId].cls === 'pistol' ? 0.03 : 0.035; this.kickRot += 0.012; }
        else this.anim.play('act', c.fire, { fade: 0.02, restart: true, onEnd: end });
        { const d = WEAPON_DEFS[this.weaponId]; PlayerCtl.impact(0.006 + d.recoil * 0.5, (Math.random() - 0.5) * (0.006 + d.recoil * 0.35)); }
        if (!Settings.data.hideMuzzleFlash) { this.flash.visible = true; this.flashT = 0.045; flashLook(this.flash); if (this.flash.parent) this.lightT = VM_LIGHT_T; }
        break;
      case 'reload': {
        const clip = AnimLib.get(c.reload);
        this.anim.play('act', c.reload, { fade: 0.1, restart: true, speed: clip.dur / arg, onEnd: end });
        break;
      }
      case 'reloadStart': this.anim.play('act', c.reloadStart, { fade: 0.08, restart: true, onEnd: hold }); break;
      case 'reloadShell': this.anim.play('act', c.reloadShell, { fade: 0.04, restart: true, onEnd: hold }); break;
      case 'reloadEnd': this.anim.play('act', c.reloadEnd, { fade: 0.05, restart: true, onEnd: end }); break;
      case 'inspect': if (c.inspect) this.anim.play('act', c.inspect, { fade: 0.15, restart: true, onEnd: () => this.anim.stop('act', 0.25) }); break;
      case 'attack':
        this.anim.play('act', c.attack[arg ? 1 : 0], { fade: 0.03, restart: true, onEnd: end });
        PlayerCtl.impact(-0.004, arg ? -0.014 : 0.014, 0.09);    // jab: tilt toward the punching hand
        break;
      case 'heavy':
        if (c.heavy) this.anim.play('act', c.heavy, { fade: 0.03, restart: true, onEnd: end });
        PlayerCtl.impact(-0.012, 0.008, 0.16);
        break;
      case 'pull': this.anim.play('act', c.pull, { fade: 0.04, restart: true, onEnd: hold }); break;
      case 'cocked': this.anim.play('act', c.cocked, { fade: 0.06, onEnd: hold }); break;
      case 'release': this.anim.play('act', c.release, { fade: 0.03, restart: true, onEnd: hold }); break;
      // the Bow: drawn while the right button's held (it stays drawn at the end), loosed from the draw
      case 'draw': if (c.draw) this.anim.play('act', c.draw, { fade: 0.08, restart: true, onEnd: hold }); break;
      case 'loose':
        this.anim.play('act', c.loose || c.fire, { fade: 0.03, restart: true, onEnd: end });
        PlayerCtl.impact(0.012, (Math.random() - 0.5) * 0.01, 0.14);
        break;
    }
  },

  /** in the aim pose: the turn (about the front post, in the arms' own space) that brings the rear
      notch onto the line from the eye through the post, and the shift that puts the post on the
      crosshair. o: the two sights' real middles sideways (VM_SIGHTS_LEVEL) */
  measureSights(def, o) {
    const pts = Assets.points(def.model), body = this.att.parts.body;
    if (!pts.sight || !pts.fsight || !body) return null;
    // (with the arms held still, as aiming holds them: no sway, bob or swap)
    const h = this.holder, hp = h.position.clone(), hq = h.quaternion.clone();
    h.position.set(0, 0, 0); h.quaternion.identity();
    this.anim.layer('ads').weight = 1;
    this.anim.apply();
    h.updateMatrixWorld(true);
    const F = h.worldToLocal(pts.fsight.clone().add(new THREE.Vector3(o.fx || 0, 0, 0)).applyMatrix4(body.matrixWorld));
    const R = h.worldToLocal(pts.sight.clone().add(new THREE.Vector3(o.rx || 0, 0, 0)).applyMatrix4(body.matrixWorld));
    const O = h.worldToLocal(World.vmCamera.getWorldPosition(new THREE.Vector3()));   // the eye (it looks along -z)
    h.position.copy(hp); h.quaternion.copy(hq);
    const t = new THREE.Vector3(O.x - F.x, O.y - F.y, 0);                            // the post onto the eye's line
    const q = new THREE.Quaternion().setFromUnitVectors(R.clone().sub(F).normalize(), O.clone().sub(F).sub(t).normalize());
    return 2 * Math.acos(Math.min(1, Math.abs(q.w))) < 0.2 ? { at: F, q, t } : null;
  },

  muzzleWorld(out) {
    // muzzle in arms-space -> same screen spot in the world camera, a little way out
    if (!this.flash.parent) return out.copy(World.camera.position);
    this.holder.updateMatrixWorld(true);
    this.flash.getWorldPosition(out);
    out.project(World.vmCamera);
    out.z = 0.2;
    out.unproject(World.camera);
    const cp = World.camera.position;
    return out.sub(cp).normalize().multiplyScalar(1.1).add(cp);
  },

  /** where what the weapon fires (the RPG's rocket, an arrow, a dagger; left: the Daggers' left one) leaves
      it on screen, put into the world as far from the camera as it is from the arms' camera, so what flies
      off takes over from it where it was (projectiles.js) */
  launchWorld(out, left) {
    const cp = World.camera.position;
    if (!this.att) return out.copy(cp);
    this.holder.updateMatrixWorld(true);
    if (!launchPoint(this.att, WEAPON_DEFS[this.weaponId], left, out)) return out.copy(cp);
    const dist = clamp(out.distanceTo(World.vmCamera.getWorldPosition(_vft)), 0.6, 2.5);
    out.project(World.vmCamera);
    out.z = 0.2;
    out.unproject(World.camera);
    return out.sub(cp).normalize().multiplyScalar(dist).add(cp);
  },

  /** look: how the view turned this frame, in mouse pixels (default: your mouse) */
  update(dt, agent, adsTarget, look) {
    if (!this.rig) return;
    const a = this.anim;
    const busy = a.current('act');
    // (Aiming Animation off, Settings: the gun stays where it is, unless it has a scope: their ask, 2026-12-10)
    const def = WEAPON_DEFS[this.weaponId], canAds = !!this.adsClip && !agent.rl && (Settings.data.aimAnim !== false || !!(def && def.scope));
    this.ads = damp(this.ads, canAds ? adsTarget : 0, 18, dt);
    a.layer('ads').weight = this.ads;
    if (this.ads > 0.4 && busy && busy.clip.name === this.clips().inspect) a.stop('act', 0.1);
    a.update(dt);
    a.apply();
    // (the RPG's rocket, the arrow, the Daggers: in hand by what's left: ammoLook; the Bow bent: bow.js)
    if (def && def.proj) {
      ammoLook(this.att, def, agent.ammo[def.id] || 0, agent.rl);
      if (def.charge) Bow.pose(this.att, this.rig.joints.VM_Pin);
    }
    const sp = Math.hypot(agent.vel.x, agent.vel.z);
    const walking = agent.grounded && sp > 1 && !agent.sliding;
    this.bobT += dt * (walking ? sp * 0.95 : 1.2);
    const amp = (walking ? clamp(sp / 10, 0.3, 1) * 0.028 : 0.004) * (1 - this.ads * 0.85);
    const bx = Math.sin(this.bobT) * amp, by = -Math.abs(Math.cos(this.bobT)) * amp * 0.9;
    const m = look || Input.mouse;
    this.swayX = damp(this.swayX, clamp(-m.dx * 0.0006, -0.05, 0.05) * (1 - this.ads * 0.8), 10, dt);
    this.swayY = damp(this.swayY, clamp(m.dy * 0.0006, -0.05, 0.05) * (1 - this.ads * 0.8), 10, dt);
    this.kick = damp(this.kick, 0, 14, dt);
    this.kickRot = damp(this.kickRot, 0, 12, dt);
    if (agent.landSpeed > 8) {
      this.land = Math.min(0.08, agent.landSpeed * 0.004);
      PlayerCtl.impact(-Math.min(0.03, agent.landSpeed * 0.0012), 0, 0.2);    // landing dip
    }
    this.land = damp(this.land, 0, 10, dt);
    this.crouchK = damp(this.crouchK, agent.crouching || agent.sliding ? 1 : 0, 22, dt);     // (in step with the eye: player.js)
    // slide tilt eases out when you get up (it used to snap back)
    this.slideK = damp(this.slideK || 0, agent.sliding ? 1 : 0, agent.sliding ? 10 : 13, dt);
    this.swapK = damp(this.swapK || 0, 0, 11, dt);
    // an empty utility slot (thrown, recharging): after the throw the arms go down out of view
    this.emptyK = damp(this.emptyK || 0, agent.utilEmpty() ? 1 : 0, 7, dt);
    const e = this.emptyK * this.emptyK * (3 - 2 * this.emptyK);
    const sw = Math.max(this.swapK * this.swapK * (3 - 2 * this.swapK), e);   // smoothstep: fast start, soft finish
    const h = this.holder;
    h.visible = this.emptyK < 0.97;
    // aiming: the sights must sit exactly on the crosshair, so the crouch / slide / landing
    // offsets fade out with ADS (only the straight-back kick stays)
    // sliding: the arms drop low and turn aside; a shot, punch, reload or throw brings them
    // straight back up and keeps them up a moment
    if (busy && !busy.ended) this.upT = 0.6; else this.upT -= dt;
    const down = agent.sliding && this.upT <= 0;
    this.dropK = damp(this.dropK, down ? 1 : 0, down ? 8 : 16, dt);
    const dk = this.dropK * this.dropK * (3 - 2 * this.dropK);
    const off = 1 - this.ads;
    h.position.set((bx + this.swayX + this.slideK * 0.015 + dk * 0.08) * off,
      (by + this.swayY - this.land - this.crouchK * 0.02 - this.slideK * 0.025 - dk * 0.22) * off - sw * 0.28, this.kick);
    h.rotation.set((this.kickRot * 0.6 + this.swayY * 1.5 - dk * 0.22) * off - sw * 0.7, this.swayX * 2.2 * off,
      // sliding: the arms roll clockwise (to the right), the same way the view and crosshair turn
      (bx * 1.2 - this.slideK * 0.18 + this.swayX * 1.4 - dk * 0.2) * off + sw * 0.25);
    // the sights lined up (VM_SIGHTS_LEVEL), as much as it's aimed: turned about the front post, and
    // the post moved onto the crosshair
    if (this.sightFix && this.ads > 0.001) {
      const fx = this.sightFix, q = _vfq.copy(_vfi).slerp(fx.q, this.ads);
      const shift = _vfo.copy(fx.at).sub(_vft.copy(fx.at).applyQuaternion(q)).addScaledVector(fx.t, this.ads).applyQuaternion(h.quaternion);
      h.quaternion.multiply(q);
      h.position.add(shift);
    }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
    if (this.lightT > 0) {
      this.lightT -= dt;
      if (this.flash.parent) this.flash.getWorldPosition(this.light.position);
      this.light.intensity = this.lightT > 0 ? VM_LIGHT_I * this.lightT / VM_LIGHT_T : 0;
    }
    this._q.copy(World.camera.quaternion).invert();
    World.aimVmSun(this._q);
    World.vmCamera.fov = 60 - this.ads * 8;
    World.vmCamera.updateProjectionMatrix();
  },

  scoped() { return this.weaponId && WEAPON_DEFS[this.weaponId].scope && this.ads > 0.85; }
};
