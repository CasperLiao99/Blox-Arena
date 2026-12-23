/* =====================================================================
   character.js — Agent (player / bot / dummy / lobby NPC) and Combat.
   ===================================================================== */
'use strict';

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _fo = new THREE.Vector3(), _fa = new THREE.Vector3(), _fd = new THREE.Vector3(), _fm = new THREE.Vector3(), _fe = new THREE.Vector3();
const _fr = new THREE.Vector3(), _fu = new THREE.Vector3();
const _tp = new THREE.Vector3(), _tv = new THREE.Vector3(), _td = new THREE.Vector3(), _tr = new THREE.Vector3(), _te = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _slope = { x: 0, z: 0 };        // (the ramp under a slide: World.slopeAt)
const AXIS_X = new THREE.Vector3(1, 0, 0);
// a body's shot, seen in third person (their ask, 2026-12-14): how hard each gun kicks it (1, the Sniper's: at the
// top of its kick the arms are up about 15 degrees, the shoulders back 5). Shots close together stack (the AK's, the
// Uzi's: a judder, the arms held up a little while it fires)
const TP_KICK = { ak: 0.42, shotgun: 0.95, sniper: 1.0, rpg: 0.8, g17: 0.5, mp: 0.3, revolver: 0.85 };
const _octoD = new THREE.Vector3(), _octoUp = new THREE.Vector3(0, 1, 0);
let _agentId = 0;

/* the muzzle flash (their ask, 2026-12-14: "high quality fire"): three looks, one picked as it shows
   (flashLook). Each a soft orange glow, flame tongues of uneven length out of a yellow middle, a white-hot
   core */
const FLASH_TEXS = [0, 1, 2].map(k => {
  const S = 128, m = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const glow = g.createRadialGradient(m, m, 0, m, m, m * 0.62);
  glow.addColorStop(0, 'rgba(255,190,90,0.55)'); glow.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = glow; g.fillRect(0, 0, S, S);
  const n = 5 + k;
  for (let i = 0; i < n; i++) {
    const a = k * 0.7 + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.5, len = m * (0.55 + Math.random() * 0.42), w = m * (0.09 + Math.random() * 0.07);
    g.save(); g.translate(m, m); g.rotate(a);
    const lg = g.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,250,215,1)'); lg.addColorStop(0.35, 'rgba(255,205,95,0.95)'); lg.addColorStop(0.75, 'rgba(255,135,40,0.55)'); lg.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(len * 0.45, -w * 0.9, len, 0); g.quadraticCurveTo(len * 0.45, w * 0.9, 0, w); g.closePath(); g.fill();
    g.restore();
  }
  const core = g.createRadialGradient(m, m, 0, m, m, m * 0.3);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.5, 'rgba(255,246,200,0.9)'); core.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = core; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
});
const FLASH_TEX = FLASH_TEXS[0];
/** a muzzle flash's new look as it shows: one of the three, turned any way, a little bigger or smaller (a gun's
    (makeMuzzleFlash): its flames out along the barrel too, turned any way about it, a new length) */
function flashLook(s) {
  const u = s.userData, st = u.star || s, size = u.size || 0.5;
  st.material.map = FLASH_TEXS[(Math.random() * FLASH_TEXS.length) | 0];
  st.material.rotation = Math.random() * 6.28;
  st.scale.setScalar(size * (0.82 + Math.random() * 0.36));
  if (u.plume) {
    const pl = u.plume, w = size * (0.6 + Math.random() * 0.22);
    pl.material.map = PLUME_TEXS[(Math.random() * PLUME_TEXS.length) | 0];
    pl.rotation.z = Math.random() * Math.PI;
    pl.scale.set(w, w, size * (1.6 + Math.random() * 0.9));
  }
}
function makeFlashSprite(size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.setScalar(size || 0.5);
  s.userData.size = size || 0.5;
  s.visible = false;
  return s;
}
/* a gun's muzzle flash (their asks, 2026-12-14: "high quality fire", then "better muzzle flash effect"): the star
   above, facing you, over flames going out along the barrel: two plumes crossed round it, turned any way and a new
   length each shot (flashLook), so from the side it's a burst of fire out in front of the gun, not a flat star.
   The plumes see-through, not added light, so they show on the white maps. FX.muzzleFx: its light and smoke */
const PLUME_TEXS = [0, 1].map(k => {
  const W = 128, H = 64, m = H / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // (the barrel's end at the left, its flames going right)
  const body = g.createRadialGradient(W * 0.1, m, 0, W * 0.1, m, W * 0.5);
  body.addColorStop(0, 'rgba(255,214,120,0.75)'); body.addColorStop(0.5, 'rgba(255,140,40,0.32)'); body.addColorStop(1, 'rgba(255,100,20,0)');
  g.fillStyle = body; g.fillRect(0, 0, W, H);
  const n = 4 + k;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * (0.55 + k * 0.15) + (Math.random() - 0.5) * 0.18;
    const len = W * (i === (n >> 1) ? 0.92 : 0.5 + Math.random() * 0.36), w = H * (0.1 + Math.random() * 0.06);
    g.save(); g.translate(W * 0.04, m); g.rotate(a);
    const lg = g.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,250,220,1)'); lg.addColorStop(0.3, 'rgba(255,212,100,0.95)'); lg.addColorStop(0.7, 'rgba(255,128,36,0.6)'); lg.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(len * 0.4, -w * 1.1, len, 0); g.quadraticCurveTo(len * 0.4, w * 1.1, 0, w); g.closePath(); g.fill();
    g.restore();
  }
  // (white-hot where it leaves the barrel)
  const core = g.createRadialGradient(W * 0.08, m, 0, W * 0.08, m, H * 0.42);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.6, 'rgba(255,244,200,0.7)'); core.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = core; g.fillRect(0, 0, W, H);
  // (no hard edge where the picture ends: thinned to nothing at its sides and its end)
  g.globalCompositeOperation = 'destination-in';
  for (const [x1, y1] of [[W, 0], [0, H]]) {
    const e = g.createLinearGradient(0, 0, x1, y1);
    e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(x1 ? 0.07 : 0.22, 'rgba(0,0,0,1)'); e.addColorStop(x1 ? 0.88 : 0.78, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = e; g.fillRect(0, 0, W, H);
  }
  g.globalCompositeOperation = 'source-over';
  return new THREE.CanvasTexture(c);
});
/** the plumes: two squares crossed along -z (the barrel's way), from z = 0 (the muzzle: the picture's left) to z = -1 */
const PLUME_GEO = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, -1, 0.5, 0, -1, 0, -0.5, 0, 0, 0.5, 0, 0, -0.5, -1, 0, 0.5, -1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1], 2));
  g.setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7]);
  return g;
})();
function makeMuzzleFlash(size) {
  const g = new THREE.Group(), star = makeFlashSprite(size);
  star.visible = true;
  const plume = new THREE.Mesh(PLUME_GEO, new THREE.MeshBasicMaterial({ map: PLUME_TEXS[0], transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  plume.frustumCulled = false;
  plume.renderOrder = 1; star.renderOrder = 2;
  g.add(plume, star);
  g.userData = { size, star, plume };
  g.visible = false;
  return g;
}

class Agent {
  constructor(o) {
    this.id = ++_agentId;
    this.name = o.name || 'Guest';
    this.team = o.team || 'blue';
    this.kind = o.kind || 'bot';            // player | bot | dummy | npc
    this.isPlayer = this.kind === 'player';
    this.colors = o.colors || { skin: '#f5cd30', shirt: TEAMS[this.team] ? TEAMS[this.team].shirt : '#2f6fdb', pants: '#2b3445' };
    this.rig = Assets.makeRig('r15', this.colors);
    Assets.setShadows(this.rig, true);
    World.scene.add(this.rig.root);
    this.anim = new Animator(this.rig);
    this.anim.layer('base'); this.anim.layer('upper');   // composite order: legs first, weapon pose on top
    this.anim.trackVisibility({ LeftItem: 0, GunMag: 1, GunPin: 1, RightGrip: 1 });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.bodyYaw = 0;
    this.height = STAND_HEIGHT;
    this.grounded = true; this.airTime = 0; this.landSpeed = 0; this.hitWall = false; this.snapDY = 0;
    this.crouching = false; this.sliding = false; this.slideDir = new THREE.Vector3(); this.slideSpeed = 0; this.slideCooldown = 0; this.dustT = 0;
    this.wantCrouch = false;
    this.airUsed = new Set();       // the weapons whose air jump is used up till you land: each has its own (Agent.jump)
    this.hp = 150; this.maxHp = 150; this.alive = true; this.deadT = 0;
    this.loadout = (o.loadout || DEFAULT_LOADOUT).slice();
    this.slot = 0; this.lastSlot = 1;
    this.ammo = {}; this.reserve = {}; this.nades = {}; this.utilCd = {}; this.stabWin = 0;
    this.fireCd = 0; this.equipT = 0; this.reloadT = 0; this.rl = null; this.meleeT = 0; this.punchSide = 0; this.meleeHeavy = false;
    this.nadeState = null; this.nadeT = 0; this.cookT = 0; this.cooking = false; this.nadeHeld = false; this.nadeQuick = false;
    this.drawing = false; this.drawT = 0; this.burstLeft = 0; this.burstT = 0;     // (the Bow drawn; the Daggers' second throw)
    this.quickReturn = 0; this.quickBackT = 0;
    this.inspecting = 0; this.ads = 0; this.flashT = 0; this.recoilKick = 0; this.kickV = 0; this.muzzleT = 0;
    this.kills = 0; this.deaths = 0; this.damage = 0; this.roundKills = 0;
    this.assists = 0; this.taken = 0; this.hitters = new Set();     // (who hurt this life: their assist if someone else finishes)
    this.wish = new THREE.Vector3();
    this.emote = null; this.speedMul = 1;
    this.unarmed = !!o.unarmed;
    this.wraps = o.wraps || null;           // a bot's or another player's wraps by weapon (yours: Settings.data.wrapOn)
    this.charms = o.charms || null;         // ...their charms and finishers by weapon, as looks (charms.js; yours: Settings.data.charmOn, finOn)
    this.fins = o.fins || null;
    this.weaponAtt = null; this.flash = makeMuzzleFlash(0.55); this.muzzle = null;
    this.ai = {};
    this.invulnerable = o.invulnerable || false;
    this.tagEl = null; this.bub = this.cbub = null;      // (chat bubbles: bubbles.js)
    this.lastHitBy = null;
    this.refill();
    this.equip(0, true);
  }

  get weapon() { return WEAPON_DEFS[this.loadout[this.slot]] || WEAPON_DEFS.fists; }      // (none left, an admin's deleted them all: empty hands anyway)

  /** full mags and reserve, utilities reset (grenade ready, flashbangs back to their per-round count) */
  refill() { for (const id of this.loadout) this.refillOne(id); this.dups = null; this.dupLoose = false; }
  refillOne(id) {
    const d = WEAPON_DEFS[id];
    if (!d) return;
    if (d.mag) { this.ammo[id] = d.mag; this.reserve[id] = d.reserve || 0; }
    if (d.throwable) { this.utilCd[id] = 0; this.nades[id] = d.perRound || 0; }
  }

  /* copies of one weapon in the hotbar (an admin's spawned ones, admin.js): each its own rounds, spare rounds and
     recharge (their call, 2026-12-14: "if I spawn 5 AK47 if I just shoot with first AK47 when I switch second AK47 it
     just continue the first AK47's ammo"). ammo[id], reserve[id], utilCd[id] and nades[id] are the copy in your hands'
     (out of your hands, the last one held); the other copies' are kept by slot in dups (dupKeep, dupTake), a copy
     never held yet full. dupLoose: the copy that was in your hands is gone (dupGone): nothing to keep */
  hasDup(id) { const i = this.loadout.indexOf(id); return i >= 0 && this.loadout.indexOf(id, i + 1) >= 0; }
  dupKeep(slot) {
    const id = this.loadout[slot];
    if (id === undefined || !this.hasDup(id)) return;
    (this.dups || (this.dups = {}))[slot] = { id, a: this.ammo[id], r: this.reserve[id], cd: this.utilCd[id] || 0, n: this.nades[id] };
  }
  dupTake(slot) {
    const id = this.loadout[slot];
    if (id === undefined || !this.hasDup(id)) return;
    const k = this.dups && this.dups[slot];
    if (k && k.id === id) { this.ammo[id] = k.a; this.reserve[id] = k.r; this.utilCd[id] = k.cd; this.nades[id] = k.n; }
    else this.refillOne(id);
    if (this.dups) delete this.dups[slot];
  }
  /** a copy of id about to go on the hotbar (admin.js equip): the one already there, out of your hands, keeps its own */
  dupAdd(id) {
    const i = this.loadout.indexOf(id);
    if (i < 0 || this.hasDup(id) || i === this.slot) return;
    (this.dups || (this.dups = {}))[i] = { id, a: this.ammo[id], r: this.reserve[id], cd: this.utilCd[id] || 0, n: this.nades[id] };
  }
  /** the copy of id in your hands, at slot s, just taken off the hotbar (admin.js deleteWeapon): the others' kept
      stock moves down with their slots; one copy left holds its own again */
  dupGone(s, id) {
    if (this.dups) {
      const d = {};
      for (const k in this.dups) { const i = +k; if (i < s) d[i] = this.dups[k]; else if (i > s) d[i - 1] = this.dups[k]; }
      this.dups = d;
    }
    if (this.loadout.filter(x => x === id).length === 1) {
      const i = this.loadout.indexOf(id), k = this.dups && this.dups[i];
      if (k && k.id === id) { this.ammo[id] = k.a; this.reserve[id] = k.r; this.utilCd[id] = k.cd; this.nades[id] = k.n; delete this.dups[i]; }
      else this.refillOne(id);
    }
    this.dupLoose = true;
  }
  /** what's in the copy in slot i (the hotbar's counts): { ammo, reserve, cd, n } */
  slotStock(i) {
    const id = this.loadout[i], d = WEAPON_DEFS[id] || {};
    if (i !== this.slot && this.hasDup(id)) {
      const k = this.dups && this.dups[i];
      if (k && k.id === id) return { ammo: k.a, reserve: k.r, cd: k.cd || 0, n: k.n };
      return { ammo: d.mag, reserve: d.reserve || 0, cd: 0, n: d.perRound || 0 };
    }
    return { ammo: this.ammo[id], reserve: this.reserve[id], cd: this.utilCd[id] || 0, n: this.nades[id] };
  }

  utilReady(id) {
    const d = WEAPON_DEFS[id];
    if (!d || !d.throwable) return false;
    if (G.state === 'range' || (this.isPlayer && AdminTools.get('ammo'))) return true;      // (Infinite Ammo: admin.js)
    return d.recharge ? (this.utilCd[id] || 0) <= 0 : (this.nades[id] || 0) > 0;
  }

  /** ids: the four you picked (an admin's spawned ones go on after them, admin.js extra; baseN: how many of the
      four are still there) */
  setLoadout(ids) {
    this.loadout = this.kit(ids);
    this.baseN = Math.min(4, ids.length);
    this.refill();
    this.nadeState = null;
    this.equip(Math.min(this.slot, this.loadout.length - 1), true);
  }

  setUnarmed(on) {
    this.unarmed = on;
    if (on) {
      Sfx.stop('wpn' + this.id);
      detachWeapon(this.weaponAtt);
      this.weaponAtt = null; this.muzzle = null;
      this.anim.stop('upper', 0.2);
      this.nadeState = null; this.reloadT = 0;
    } else this.equip(this.slot, true);
  }

  spawn(sp) {
    this.lives = (this.lives || 0) + 1;          // (which body this is: a map's scripts have each as a Character of its own, rbx_game.js)
    this.pos.set(sp.x, sp.y || 0, sp.z);
    this.vel.set(0, 0, 0);
    this.yaw = this.bodyYaw = sp.yaw || 0;
    this.pitch = 0;
    this.maxHp = fullHp(); this.hp = this.maxHp; this.alive = true; this.deadT = 0;      // (the FFA's 100: core.js)
    this.height = STAND_HEIGHT; this.crouching = this.sliding = false;
    this.grounded = true; this.airUsed.clear(); this.snapDY = 0;
    this.reloadT = 0; this.rl = null; this.fireCd = 0; this.meleeT = 0; this.stabWin = 0; this.stabCd = 0; this.inspecting = 0; this.flashT = 0;
    this.nadeState = null; this.quickBackT = 0; this.drawing = false; this.drawT = 0; this.burstLeft = 0;
    this.hitters.clear();
    this.refill();
    this.rig.root.visible = true;
    this.rig.root.position.copy(this.pos);
    if (!this.unarmed) this.equip(0, true);
    this.lastHitBy = null;
  }

  // ---------------------------------------------------------------- weapons
  /** keepSounds: the automatic way back after a quick melee / quick utility (the punch or slash
      finishes; it wasn't you switching) */
  equip(slot, instant, keepSounds) {
    if (slot < 0 || slot >= this.loadout.length) return;
    const id = this.loadout[slot];
    const def = WEAPON_DEFS[id];
    if (this.unarmed) {
      if (slot !== this.slot || this.dupLoose) { if (!this.dupLoose) this.dupKeep(this.slot); this.dupLoose = false; this.slot = slot; this.dupTake(slot); }
      return;
    }
    if (this.nadeState === 'pull' || this.nadeState === 'cocked') return;   // a live grenade is in hand
    // you can take out the utility slot while it recharges (2026-12-07, their call): empty
    // hands (the arms drop out of view, viewmodel.js), its clock on the hotbar, and the next one
    // comes out by itself once it's back (update). Bots skip it.
    if (def.throwable && !instant && !this.utilReady(id) && !this.isPlayer) return;
    // (a copy of the same weapon: the one put away keeps its own rounds, this one has its own: dupKeep)
    const moved = slot !== this.slot || this.dupLoose;
    if (moved && !this.dupLoose) this.dupKeep(this.slot);
    if (slot !== this.slot) this.lastSlot = this.slot;
    this.slot = slot;
    if (moved) { this.dupLoose = false; this.dupTake(slot); }
    // switching cancels a reload: before the new mag is in you keep the old ammo, after it
    // (the cooldown part) the gun is simply ready
    this.reloadT = 0; this.rl = null; this.inspecting = 0; this.nadeState = null; this.quickBackT = 0;
    this.drawing = false; this.drawT = 0; this.burstLeft = 0;
    this.equipT = instant ? 0 : (def.equip || 0.32);
    detachWeapon(this.weaponAtt);
    this.weaponAtt = attachWeapon(this.rig, id);
    if (def.charge) Bow.setup(this.weaponAtt);                       // (it bends as it's drawn: bow.js)
    Progress.applyWrap(this.weaponAtt, Progress.wrapFor(this, id));
    Charms.put(this.weaponAtt, Progress.charmFor(this, id));        // (its charm, hanging off it)
    this.muzzle = null;
    if (this.weaponAtt.parts.body && def.mag && !def.noFlash) {        // (no flash off a bow or a dagger)
      const pts = Assets.points(def.model);
      this.flash.position.copy(pts.muzzle || new THREE.Vector3(0, 0.1, -1)).add(_v1.set(0, 0, -0.08));
      this.weaponAtt.parts.body.add(this.flash);
      this.muzzle = this.flash;
    }
    for (const o of this.weaponAtt.objects) o.traverse(m => { if (m.isMesh && !m.userData.ring) { m.castShadow = true; m.receiveShadow = true; } });     // (a charm's glass ring casts no shadow)
    this.anim.play('upper', WEAPON_CLIPS[def.id].tp, { fade: instant ? 0 : 0.18 });
    this.speedMul = def.speedMul || 1;
    // the weapon put away takes its sounds with it: a shot still ringing (the sniper's is long), a
    // swing, a reload, a pump, a bolt, its equip sound. Switching slots, a quick melee and a quick
    // utility all come through here (their rule, 2026-12-08); for everyone, not just you
    if (!keepSounds) Sfx.stop('wpn' + this.id);
    if (VM.of(this)) VM.setWeapon(id, instant);       // (yours, or the one you watch once you're out)
    if (this.isPlayer) { UI.onWeaponChanged(); if (!instant) Sfx.playTag('wpn' + this.id, 'equip', 0.7); }
  }

  quickSwitch() { if (this.lastSlot !== this.slot) this.equip(this.lastSlot); }
  /** a slot the player picked (its key, a tap or a click on the hotbar): the weapon that's out already stays out, as it is
      (their ask, 2026-12-21: pressing its key again over and over took it out again each time, its draw played again) */
  choose(slot) { if (slot !== this.slot || this.dupLoose) this.equip(slot); }
  /** the four ids with an admin's spawned weapons after them (admin.js Equip Weapon; most have none) */
  kit(ids) { return this.extra && this.extra.length ? ids.slice(0, 4).concat(this.extra) : ids.slice(); }
  /** where your melee (2) or your utility (3) is on your hotbar (-1: not there). The usual four: slots 2 and 3;
      an admin's deleted and spawned weapons move them (admin.js) */
  slotOf(k) { return this.loadout.findIndex(id => WEAPON_DEFS[id] && WEAPON_DEFS[id].slot === k); }

  /* Reload in two parts. Part 1 loads the new magazine (the ammo is in at the end of it).
     Part 2 is the rest of the animation (racking the gun): a cooldown you can skip by
     switching weapons, quick melee or quick utility. The shotgun loads shell by shell
     instead, and can fire the shells it already has at any time. */
  /** rounds left to load: the reserve (like Rivals, each gun carries its own total). Bots
      never run dry, and in the range an empty reserve fills straight back up. */
  spareAmmo(def) {
    if (!this.isPlayer || !def.reserve) return Infinity;
    if (this.reserve[def.id] <= 0 && (G.state === 'range' || (this.isPlayer && (AdminTools.get('reserve') || AdminTools.get('ammo'))))) this.reserve[def.id] = def.reserve;     // (Infinite Ammo Reserve: admin.js)
    return this.reserve[def.id] || 0;
  }
  takeAmmo(def, n) {
    const got = Math.min(n, this.spareAmmo(def));
    if (this.isPlayer && def.reserve && !AdminTools.get('reserve') && !AdminTools.get('ammo')) this.reserve[def.id] -= got;
    return got;
  }

  reload() {
    const def = this.weapon;
    if (!this.alive || this.unarmed || !def.mag || this.rl || this.equipT > 0 || this.nadeState || this.ammo[def.id] >= def.mag) return;
    if (this.spareAmmo(def) <= 0) { if (this.isPlayer) Sfx.play('empty', 0.6); return; }
    this.inspecting = 0;
    const c = WEAPON_CLIPS[def.id];
    if (def.shells) {
      this.rl = { kind: 'shells', stage: 'start', t: 0, done: false };
      this.reloadT = 1;
      this.anim.play('upper', c.tpShell, { fade: 0.12, restart: true });
      if (VM.of(this)) VM.play('reloadStart');
    } else {
      this.rl = { kind: 'mag', t: 0, dur: def.reload, magAt: def.reload * magInFraction(def.id), loaded: false };
      this.reloadT = def.reload;
      const clip = AnimLib.get(c.tpReload);
      this.anim.play('upper', c.tpReload, { fade: 0.12, restart: true, speed: clip.dur / def.reload });
      if (VM.of(this)) VM.play('reload', def.reload);
    }
    if (this.isPlayer) { UI.onAmmo(); Net.fx({ k: 'rl' }); }
  }

  // ---------------------------------------------------------------- online: another player
  /* What someone else's game did, shown on their body here. No hits are worked out from these:
     their own game sends those to the server. */
  /** their weapon `id` in their hands now; their next update may still say the old one, so the
      slot from updates waits a moment (Net.place) */
  remoteHold(id) {
    const slot = this.loadout.indexOf(id);
    if (slot >= 0 && slot !== this.slot) this.equip(slot, true);
    this.slotHold = 0.3;
    return this.weapon.id === id;
  }
  remoteShot(id, ends) {
    const def = WEAPON_DEFS[id];
    if (!isWeaponId(id) || !def.mag || !Array.isArray(ends)) return;
    this.remoteHold(id);                     // (drawn even if their weapons aren't known here yet)
    const watched = VM.of(this);
    if (watched) VM.play('fire');
    const from = watched ? VM.muzzleWorld(_fm) : this.muzzleWorld(_fm), sn = id === 'sniper';
    for (const e of ends) {
      if (!Array.isArray(e)) continue;
      FX.tracer(from, _fe.set(+e[0] || 0, +e[1] || 0, +e[2] || 0), sn ? 0xcdebff : 0xfff1a8, sn ? 0.06 : 0.035, sn ? 5 : 2.6);
      FX.bulletHole(from, _fe, Physics.force(def));   // (a mark if it ended on the wall or the floor)
    }
    this.muzzleT = 0.05;
    FX.muzzleFx(from, this);
    this.tpKick(def);
    Sfx.playTag('wpn' + this.id, def.sound, 0.55, this.pos);
  }
  remoteMelee(id, heavy) {
    if (!isWeaponId(id) || !WEAPON_DEFS[id].melee) return;
    if (!this.remoteHold(id)) { Sfx.playTag('wpn' + this.id, heavy && WEAPON_DEFS[id].cls === 'knife' ? 'backstabSwing' : WEAPON_DEFS[id].sound, 0.4, this.pos); return; }
    this.fireCd = this.stabCd = 0;
    this.startMelee(lookDir(this.bodyYaw, this.pitch, _v1), heavy && this.weapon.cls === 'knife');
  }
  remoteThrow(id, o, v, fuse) {
    if (!isWeaponId(id) || !WEAPON_DEFS[id].throwable || !Array.isArray(o) || !Array.isArray(v)) return;
    if (this.alive) {
      this.remoteHold(id);
      this.anim.play('upper', WEAPON_CLIPS.grenade.tpRelease, { fade: 0.04, restart: true,
        onEnd: () => { if (this.weapon) this.anim.play('upper', WEAPON_CLIPS[this.weapon.id].tp, { fade: 0.15 }); } });
      Sfx.play('throw', 0.4, this.pos);
      if (VM.of(this)) VM.play('release');
    }
    FX.throwNade(this, id, _tp.set(+o[0] || 0, +o[1] || 0, +o[2] || 0), _tv.set(+v[0] || 0, +v[1] || 0, +v[2] || 0), clamp(+fuse || 0.05, 0.05, 10));
  }
  /** their RPG's rocket, an arrow, a dagger (left: the Daggers' left one): it flies here only to be seen
      (their game sends its hits). mult: the Bow's charge (its streak's colour) */
  remoteProj(id, o, v, mult, left) {
    const def = WEAPON_DEFS[id];
    if (!isWeaponId(id) || !def.proj || !Array.isArray(o) || !Array.isArray(v)) return;
    const O = _tp.set(+o[0] || 0, +o[1] || 0, +o[2] || 0), V = _tv.set(+v[0] || 0, +v[1] || 0, +v[2] || 0);
    if (V.lengthSq() < 1e-4) return;
    const held = this.alive && this.remoteHold(id);
    const from = !held ? null : VM.of(this) ? VM.launchWorld(_fm, !!left) : launchPoint(this.weaponAtt, def, !!left, _fm);
    Proj.fire(this, id, O, V, { mult: clamp(+mult || 1, 1, 2), from, back: held && def.blast ? this.tubeBack(_fe) : null, remote: true });
    if (!held) return;
    if (this.rl) { this.rl = null; this.reloadT = 0; }       // (their reload was over: its end is a moment late here)
    this.ammo[id] = Math.max(0, (this.ammo[id] || 0) - 1);
    this.ammoFxT = 0.5;                    // (their updates may still say it's loaded a moment: Net.place)
    if (left) { Sfx.play(def.sound, 0.45, this.pos); return; }          // (the Daggers' second: the first played their throw)
    const drawn = this.drawing;
    this.drawing = false;
    this.shotLook(def, drawn);
  }
  /** their Bow drawn (on) or let down */
  remoteDraw(id, on) {
    const def = WEAPON_DEFS[id];
    if (!isWeaponId(id) || !def.charge || !this.alive || !this.remoteHold(id) || !!this.drawing === !!on) return;
    this.drawing = !!on; this.drawT = 0;
    this.drawLook(!!on);
  }
  remoteReload() {
    const def = this.weapon, c = WEAPON_CLIPS[def.id];
    if (!def.mag || def.shells || !c || !c.tpReload) return;
    if (VM.of(this)) VM.play('reload', def.reload);
    // a reload of its own here, timed as theirs: what shows in their hands (ammoLook) goes in when their
    // clip puts it in, and a switch of theirs (seen here as an equip) cuts it short, leaving it empty as theirs
    // is (their bug, 2026-12-14: an RPG fired, switched away and back, showed its rocket till they reloaded,
    // when this filled it as their reload began). Net.place runs it
    this.rl = { kind: 'mag', t: 0, dur: def.reload, magAt: def.reload * magInFraction(def.id), loaded: false };
    this.reloadT = def.reload;
    const dur = AnimLib.get(c.tpReload).dur;
    this.anim.play('upper', c.tpReload, { fade: 0.12, restart: true, speed: dur / def.reload,
      onEnd: () => { if (this.weapon === def) this.anim.play('upper', c.tp, { fade: 0.15 }); } });
  }

  updateReload(dt) {
    const rl = this.rl, def = this.weapon;
    rl.t += dt;
    if (rl.kind === 'mag') {
      this.reloadT = Math.max(0.0001, rl.dur - rl.t);
      if (!rl.loaded && rl.t >= rl.magAt) {
        rl.loaded = true;
        this.ammo[def.id] += this.takeAmmo(def, def.mag - this.ammo[def.id]);
        if (this.isPlayer) UI.onAmmo();
      }
      if (rl.t >= rl.dur) this.endReload();
      return;
    }
    const S = def.shells;
    if (rl.stage === 'start') {
      if (rl.t >= S.start) { rl.stage = 'shell'; rl.t = 0; rl.done = false; if (VM.of(this)) VM.play('reloadShell'); }
    } else if (rl.stage === 'shell') {
      if (!rl.done && rl.t >= S.at) {
        rl.done = true;
        this.ammo[def.id] = Math.min(def.mag, this.ammo[def.id] + this.takeAmmo(def, 1));
        if (this.isPlayer) UI.onAmmo();        // (its sound: the insert clip's "shell" marker, viewmodel.js)
      }
      if (rl.t >= S.each) {
        if (this.ammo[def.id] < def.mag && this.spareAmmo(def) > 0) { rl.t = 0; rl.done = false; if (VM.of(this)) VM.play('reloadShell'); }
        else {
          rl.stage = 'end'; rl.t = 0;
          this.anim.play('upper', WEAPON_CLIPS[def.id].tpPump, { fade: 0.1, restart: true });
          if (VM.of(this)) VM.play('reloadEnd');
        }
      }
    } else if (rl.t >= S.end) this.endReload();
  }

  endReload() {
    this.rl = null; this.reloadT = 0;
    this.anim.play('upper', WEAPON_CLIPS[this.weapon.id].tp, { fade: 0.15 });
    if (this.isPlayer) UI.onAmmo();
  }

  /** a shotgun part-way through loading can still fire what it has */
  interruptReload() {
    const rl = this.rl;
    if (!rl || rl.kind !== 'shells' || rl.stage === 'end' || this.ammo[this.weapon.id] <= 0) return false;
    this.endReload();
    if (VM.of(this)) VM.stopAct();
    return true;
  }

  /** for the HUD: phase 1 = loading (0..1), phase 2 = cooldown left (1..0) */
  reloadProgress() {
    const rl = this.rl, def = this.weapon;
    if (!rl) return null;
    if (rl.kind === 'mag') {
      if (!rl.loaded) return { phase: 1, p: clamp(rl.t / rl.magAt, 0, 1) };
      return { phase: 2, p: clamp(1 - (rl.t - rl.magAt) / (rl.dur - rl.magAt), 0, 1) };
    }
    const S = def.shells;
    if (rl.stage === 'end') return { phase: 2, p: clamp(1 - rl.t / S.end, 0, 1) };
    const part = rl.stage === 'shell' && !rl.done ? clamp(rl.t / S.at, 0, 1) : 0;
    return { phase: 1, p: clamp((this.ammo[def.id] + part) / def.mag, 0, 1) };
  }

  inspect() {
    const def = this.weapon;
    if (!this.alive || this.unarmed || this.rl || this.equipT > 0 || this.nadeState || this.drawing || !WEAPON_CLIPS[def.id].inspect) return;
    this.inspecting = AnimLib.get(WEAPON_CLIPS[def.id].inspect).dur;
    if (VM.of(this)) VM.play('inspect');
  }

  /** origin: eye position, dir: normalised aim direction, held: button was already down */
  tryFire(origin, dir, held) {
    const def = this.weapon;
    if (!this.alive || this.unarmed || this.equipT > 0 || this.fireCd > 0 || this.nadeState) return false;
    if (def.throwable) {
      if (held) return false;
      if (!this.utilReady(def.id)) { if (this.isPlayer) { Sfx.play('empty', 0.6); UI.flashSlot(3); } return false; }
      return this.beginThrow(false);
    }
    if (def.melee) return (held && !def.auto) ? false : this.startMelee(dir, false);
    if (this.rl && !this.interruptReload()) return false;
    if (held && !def.auto) return false;
    // empty: the trigger's click, at most once per the gun's own fire cooldown (their ask, 2026-12-09:
    // held down, a full-auto clicked every frame). With no spare rounds reload() would click too: once
    if (this.ammo[def.id] <= 0) {
      if (this.spareAmmo(def) > 0) this.reload();
      if (this.isPlayer) Sfx.play('empty', 0.6);
      this.fireCd = def.cooldown; this.dry = true;          // (dry: nothing went off, so a Sniper stays in its scope: player.js)
      return false;
    }
    if (!(this.isPlayer && AdminTools.get('ammo'))) this.ammo[def.id]--;      // (Infinite Ammo: admin.js)
    this.fireCd = def.cooldown; this.dry = false;
    this.inspecting = 0;
    if (def.proj) return this.fireProj(origin, dir);
    const octo = this.isPlayer ? AdminTools.octo() : 1, pellets = (def.pellets || 1) * octo;     // (Octo Mode: admin.js)
    let spreadDeg = lerp(def.spread, def.adsSpread, this.ads) * (this.crouching ? 0.75 : 1) * (this.grounded ? 1 : 1.5);
    if (octo > 1) spreadDeg = Math.max(spreadDeg, 1 + octo * 0.35);
    let boomAt = null;
    if (this.kind === 'bot') spreadDeg = Math.max(spreadDeg, 1.2) * (this.ai.spreadMul || 2.5);
    const tanS = Math.tan(spreadDeg * Math.PI / 180);
    const o = _fo.copy(origin), aim = _fa.copy(dir);
    // basis around the aim direction for cone sampling
    const right = _fr.set(aim.z, 0, -aim.x);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = _fu.crossVectors(right, aim).normalize();
    const muzzlePos = (this.isPlayer ? G.cam.mode === 'fp' : VM.of(this)) ? VM.muzzleWorld(_fm) : this.muzzleWorld(_fm);
    const relay = this.isPlayer && Net.match ? [] : null;      // online: where your tracers went, for the others
    for (let p = 0; p < pellets; p++) {
      const d = _fd.copy(aim);
      if (tanS > 0) {
        const r = tanS * Math.sqrt(Math.random()), th = Math.random() * Math.PI * 2;
        d.addScaledVector(right, r * Math.cos(th)).addScaledVector(up, r * Math.sin(th)).normalize();
      }
      const hits = def.pierce ? Combat.hitscanAll(this, o, d, def.range) : null;
      const res = hits ? (hits.list[0] || { agent: null, dist: hits.wall }) : Combat.hitscan(this, o, d, def.range);
      const list = hits ? hits.list : (res.agent ? [res] : []);
      for (const h of list) {
        const hp = _fe.copy(o).addScaledVector(d, h.dist);
        let dmg = def.damage * (h.head ? def.head : 1);
        if (def.falloff) {
          const [near, far, min] = def.falloff;
          dmg *= h.dist <= near ? 1 : h.dist >= far ? min : lerp(1, min, (h.dist - near) / (far - near));
        }
        Combat.damage(h.agent, dmg, this, h.head, hp.clone(), def.id, d.clone());
        FX.sparks(hp, h.head ? 0xffe14a : 0xff6b6b, 4);
      }
      const endDist = hits ? hits.wall : res.dist;
      const end = _fe.copy(o).addScaledVector(d, endDist);
      if (!list.length && endDist < def.range - 0.5) FX.sparks(end, 0xf1f5f9, 3);
      if (endDist < def.range - 0.5 && (hits || !res.agent)) FX.bulletHole(o, end, Physics.force(def));     // (a mark where it hit the wall or the floor; a part that isn't Anchored is knocked)
      if (p === 0 && this.isPlayer && AdminTools.get('boom')) boomAt = end.clone();     // (Explosive Hands: admin.js)
      if (p < 4 * octo || pellets === 1) {
        const sn = def.id === 'sniper';
        FX.tracer(muzzlePos, end, sn ? 0xcdebff : 0xfff1a8, sn ? 0.06 : 0.035, sn ? 5 : 2.6);
        if (relay) relay.push(Net.vec(end));
      }
    }
    if (relay) Net.fx({ k: 'shot', w: def.id, e: relay });
    if (boomAt) AdminTools.boom(boomAt, this, def.id);
    this.muzzleT = 0.05;
    FX.muzzleFx(muzzlePos, this);                // (the flash's light, a wisp of smoke)
    this.tpKick(def);
    Sfx.playTag('wpn' + this.id, def.sound, this.isPlayer ? 1 : 0.55, this.isPlayer ? null : this.pos);   // (cut if it's put away)
    if (VM.of(this)) VM.play('fire');
    if (this.isPlayer) { PlayerCtl.addRecoil(def); UI.onAmmo(); UI.crosshairKick(def.id === 'shotgun' || def.id === 'sniper' ? 14 : 5); }
    // (the last round: it reloads by itself, if there's anything to reload. Nothing left: the trigger
    // clicks only when it's pulled again)
    this.reloadSoon(def);
    return true;
  }
  /** the last round gone: it reloads by itself, if there's anything to reload. Nothing left: the trigger
      clicks only when it's pulled again */
  reloadSoon(def) {
    if (this.ammo[def.id] <= 0 && this.spareAmmo(def) > 0) setTimeout(() => { if (this.alive && this.weapon === def) this.reload(); }, 160);
    // (Infinite Ammo, admin.js: the Daggers never run out, so they never reload, and the throw's own clip (it lets
    // go of the right one, then the left, and sinks the empty fists) ended straight back on the pair in hand: "both,
    // then a single dagger, then both" (their bug, 2026-12-14, the same picture twice, the second time with a spawned
    // pair). After the pair's thrown, the next one comes up as a reload brings it, nothing reloaded: redraw)
    else if (def.burst && !(this.burstLeft > 0) && this.isPlayer && AdminTools.get('ammo')) {
      const n = this.redrawN = (this.redrawN || 0) + 1;
      setTimeout(() => { if (n === this.redrawN && this.alive && this.weapon === def && !this.rl && !(this.burstLeft > 0)) this.redraw(def); }, 160);
    }
  }
  /** a reload's look with nothing reloaded: the Daggers' next pair coming up (Infinite Ammo: reloadSoon); the others
      see a reload (Net 'rl': remoteReload) */
  redraw(def) {
    const c = WEAPON_CLIPS[def.id], clip = c && c.tpReload && AnimLib.get(c.tpReload);
    if (!clip) return;
    this.anim.play('upper', c.tpReload, { fade: 0.12, restart: true, speed: clip.dur / def.reload });
    if (VM.of(this)) VM.play('reload', def.reload);
    if (this.isPlayer) Net.fx({ k: 'rl' });
  }

  // ---------------------------------------------------------------- the RPG, the Bow, the Daggers
  /* What they fire flies (projectiles.js). The Bow's right button draws it, which charges the shot it
     looses (weapon_defs.js charge); the Daggers throw the pair, the left one a moment after the right. */
  fireProj(origin, dir) {
    const def = this.weapon;
    let mult = 1, drawn = false;
    if (def.charge && this.drawing) {
      drawn = this.drawT > 0.15;
      mult = this.chargeMult();
      if (drawn && this === G.player) UI.bowShot();          // (the charge under the crosshair: its shot)
      this.drawing = false; this.drawT = 0;
      if (this.isPlayer) Net.fx({ k: 'draw', w: def.id, h: 0 });
    }
    this.launch(origin, dir, mult, false);
    // (Octo Mode, admin.js: more of them at once, fanned out either side)
    for (let i = 1, n = this.isPlayer ? AdminTools.octo() : 1; i < n; i++) this.launch(origin, _octoD.copy(dir).applyAxisAngle(_octoUp, Math.ceil(i / 2) * (i % 2 ? 0.07 : -0.07)), mult, false);
    if (def.burst) { this.burstLeft = Math.min(def.burst.n - 1, this.ammo[def.id]); this.burstT = def.burst.gap; }
    this.shotLook(def, drawn);
    if (this.isPlayer) { PlayerCtl.addRecoil(def); UI.onAmmo(); UI.crosshairKick(def.blast ? 14 : 5); }
    this.reloadSoon(def);
    return true;
  }
  /** a gun's shot pushing the body's kick (stepKick, and the arms in the pose) */
  tpKick(def) { this.kickV = (this.kickV || 0) + 38 * (TP_KICK[def.id] || 0.5); }
  /** the kick, a spring: a snap up at the shot, its top about 67 ms on, settled by about 300 ms with hardly a swing
      past rest; stepped in fixed small steps so it's the same at any frame rate (every frame, and for the others
      online: net.js) */
  stepKick(dt) {
    let k = this.recoilKick || 0, v = this.kickV || 0;
    if (!k && !v) return;
    const n = Math.ceil(Math.min(dt, 0.1) * 240), h = Math.min(dt, 0.1) / Math.max(1, n);
    for (let i = 0; i < n; i++) { v += (-256 * k - 26 * v) * h; k += v * h; }
    if (Math.abs(k) < 1e-4 && Math.abs(v) < 1e-3) k = v = 0;
    this.recoilKick = k; this.kickV = v;
  }
  /** a shot of theirs, seen and heard: the RPG's flash and kick; the Bow let go; the Daggers' throw */
  shotLook(def, drawn) {
    const c = WEAPON_CLIPS[def.id];
    if (!def.noFlash) this.muzzleT = 0.05;
    if (!c.tpFire) this.tpKick(def);
    else this.anim.play('upper', c.tpFire, { fade: 0.04, restart: true,
      onEnd: () => { if (this.weapon === def && !this.drawing) this.anim.play('upper', c.tp, { fade: 0.15 }); } });
    Sfx.playTag('wpn' + this.id, def.sound, this.isPlayer ? 1 : 0.55, this.isPlayer ? null : this.pos);   // (cut if it's put away)
    if (VM.of(this)) VM.play(drawn && c.loose ? 'loose' : 'fire');
  }
  /** one of them off: from the eye `origin` along `dir` (a dagger's spread round it), seen leaving the weapon.
      mult: the Bow's charge; left: the Daggers' left one */
  launch(origin, dir, mult, left) {
    const def = this.weapon, d = _fd.copy(dir);
    let spreadDeg = lerp(def.spread || 0, def.adsSpread || 0, this.ads);
    if (this.kind === 'bot') spreadDeg = Math.max(spreadDeg, 1.2) * (this.ai.spreadMul || 2.5);
    if (spreadDeg > 0) {
      const right = _fr.set(d.z, 0, -d.x);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      right.normalize();
      const up = _fu.crossVectors(right, d).normalize();
      const r = Math.tan(spreadDeg * Math.PI / 180) * Math.sqrt(Math.random()), th = Math.random() * Math.PI * 2;
      d.addScaledVector(right, r * Math.cos(th)).addScaledVector(up, r * Math.sin(th)).normalize();
    }
    // (the Bow's charge: faster, up to the proj's `charged` speed at 200%)
    const P = def.proj, speed = P.charged ? P.speed + (P.charged - P.speed) * clamp(mult - 1, 0, 1) : P.speed;
    const vel = _tv.copy(d).multiplyScalar(speed);
    const fpv = this.isPlayer ? G.cam.mode === 'fp' : VM.of(this);
    const from = fpv ? VM.launchWorld(_fm, left) : launchPoint(this.weaponAtt, def, left, _fm);
    Proj.fire(this, def.id, origin, vel, { mult, from, back: def.blast ? this.tubeBack(_fe) : null });
    if (this.isPlayer) Net.fx({ k: 'proj', w: def.id, o: Net.vec(origin), v: Net.vec(vel), f: mult, h: left ? 1 : 0 });
  }
  /** the back end of the RPG's tube, in the world (its back blast), from the body's own (first person too:
      it's posed even when hidden) */
  tubeBack(out) {
    const body = this.weaponAtt && this.weaponAtt.parts.body, def = this.weapon;
    if (!body) return null;
    const b = def._back || (def._back = Assets.points(def.model).back || new THREE.Vector3(0, 0, 0.9));
    body.updateWorldMatrix(true, false);
    return out.copy(b).applyMatrix4(body.matrixWorld);
  }
  /** the Daggers: the left one goes a moment after the right, where you're aiming by then */
  updateBurst(dt) {
    const def = this.weapon;
    if (!def.burst || this.rl || this.equipT > 0 || this.nadeState || !(this.ammo[def.id] > 0)) { this.burstLeft = 0; return; }
    if ((this.burstT -= dt) > 0) return;
    this.burstLeft--; this.burstT = def.burst.gap;
    // (Infinite Ammo, admin.js: the left one too. It used to count, so the pair in hand went both, one, none and a
    // reload, round and round (their bug, 2026-12-14))
    if (!(this.isPlayer && AdminTools.get('ammo'))) this.ammo[def.id]--;
    if (this.isPlayer) PlayerCtl.aimNow(_fo, _fa);
    else { _fo.set(this.pos.x, this.pos.y + this.height * 0.85, this.pos.z); lookDir(this.yaw, this.pitch, _fa); }
    this.launch(_fo, _fa, 1, true);
    Sfx.playTag('wpn' + this.id, def.sound, this.isPlayer ? 0.8 : 0.45, this.isPlayer ? null : this.pos);
    if (this.isPlayer) UI.onAmmo();
    this.reloadSoon(def);
  }
  /** the Bow's charge now: 100% drawn under a third of the charge time, then 125%, 150%, and 200% once
      it's fully drawn (weapon_defs.js charge) */
  chargeMult() {
    const ch = this.weapon.charge;
    if (!ch || !this.drawing) return 1;
    const n = ch.steps.length - 1;
    return ch.steps[Math.min(n, Math.floor(this.drawT / ch.time * n + 1e-6))];
  }
  /** the Bow drawn (charging) while you hold the right button; let go without shooting, it's let down.
      Only when it's ready: an arrow on the string, not reloading or still letting the last one go */
  setDraw(on) {
    const def = this.weapon;
    if (on && !this.drawing) {
      if (!def.charge || !this.alive || this.unarmed || this.rl || this.equipT > 0 || this.fireCd > 0 || this.nadeState || !(this.ammo[def.id] > 0)) return;
      this.drawing = true; this.drawT = 0; this.inspecting = 0;
      this.drawLook(true);
      if (this.isPlayer) Net.fx({ k: 'draw', w: def.id, h: 1 });
    } else if (!on && this.drawing) {
      this.drawing = false; this.drawT = 0;
      this.drawLook(false);
      if (this.isPlayer) Net.fx({ k: 'draw', w: def.id, h: 0 });
    }
  }
  drawLook(on) {
    const c = WEAPON_CLIPS[this.weapon.id];
    if (on) {
      this.anim.play('upper', c.tpDraw, { fade: 0.08, restart: true });          // (its last frame stays)
      if (VM.of(this)) VM.play('draw');
      // (the others hear it charging, as in Rivals)
      Sfx.playTag('wpn' + this.id, 'bowDraw', this.isPlayer ? 0.8 : 0.5, this.isPlayer ? null : this.pos);
    } else {
      this.anim.play('upper', c.tp, { fade: 0.15 });
      if (VM.of(this)) VM.stopAct();
    }
  }

  // ---------------------------------------------------------------- melee
  startMelee(dir, heavy) {
    const def = this.weapon;
    const c = WEAPON_CLIPS[def.id];
    this.inspecting = 0;
    this.meleeHeavy = !!heavy;
    if (heavy) {
      this.fireCd = this.stabCd = def.stabCooldown;
      this.anim.play('upper', c.tpHeavy, { fade: 0.05, restart: true, onEnd: () => this.anim.play('upper', c.tp, { fade: 0.15 }) });
      this.meleeT = 0.2;
    } else {
      this.fireCd = def.cooldown;
      this.punchSide = 1 - this.punchSide;
      this.anim.play('upper', c.tpAttack[this.punchSide], { fade: 0.05, restart: true, onEnd: () => this.anim.play('upper', c.tp, { fade: 0.15 }) });
      this.meleeT = def.cls === 'knife' ? 0.14 : 0.08;
    }
    this.meleeDir = (this.meleeDir || new THREE.Vector3()).copy(dir);
    // the knife's stab (right-click / F) has its own swing sound: "Knife Backstab Swing"
    Sfx.playTag('wpn' + this.id, heavy ? 'backstabSwing' : def.sound, this.isPlayer ? 0.9 : 0.4, this.isPlayer ? null : this.pos);
    if (VM.of(this)) VM.play(heavy ? 'heavy' : 'attack', this.punchSide);
    if (this.isPlayer) Net.fx({ k: 'melee', w: def.id, h: heavy ? 1 : 0 });
    return true;
  }

  /** knife right-click: slower lunge, kills outright from behind */
  heavyMelee(dir) {
    const def = this.weapon;
    if (!this.alive || this.unarmed || def.cls !== 'knife' || this.fireCd > 0 || this.stabCd > 0 || this.equipT > 0) return false;
    return this.startMelee(dir, true);
  }

  /** F: one melee attack from any weapon, then back to it. With the knife it is the
      stab: a backstab kills, otherwise it does normal knife damage. */
  quickMelee(dir) {
    const ms = this.slotOf(2);
    if (!this.alive || this.unarmed || this.nadeState || ms < 0) return;
    const knife = WEAPON_DEFS[this.loadout[ms]].cls === 'knife';
    // the stab's cooldown runs whatever you hold, so switching can't skip it
    if (knife && this.stabCd > 0) { if (this.isPlayer) { Sfx.play('empty', 0.6); UI.flashSlot(ms); } return; }
    if (this.slot === ms) { if (this.fireCd <= 0) this.startMelee(dir, knife); return; }
    if (this.quickBackT > 0) return;
    const back = this.slot;
    this.equip(ms, true);
    this.quickReturn = back;
    this.equipT = 0; this.fireCd = 0;
    this.startMelee(dir, knife);
    this.quickBackT = knife ? 0.62 : 0.34;
  }

  /** back to the gun after a quick melee / quick utility: no equip time and no shot
      cooldown, so e.g. a sniper can fire again straight away */
  returnFromQuick(slot) {
    this.equip(slot, true, true);
    this.equipT = 0;
    this.fireCd = 0;
    if (VM.of(this)) VM.play('raise');
  }

  /** a swing that hit nobody: a part that isn't Anchored in front of them is knocked (their ask, 2026-12-22: "effected by hit") */
  meleePart() {
    const def = this.weapon, heavy = this.meleeHeavy;
    if (!def.melee || !this.alive) return;
    const eye = _v1.set(this.pos.x, this.pos.y + (this.isPlayer ? PlayerCtl.eyeHeight : this.height * 0.75), this.pos.z);
    const at = Physics.swing(eye, _v2.copy(this.meleeDir).normalize(), (heavy ? def.stabRange : def.range) + 0.6, Physics.force(def) * PHYS_SWING * (heavy ? 1.4 : 1));
    if (!at) return;
    FX.sparks(at, 0xf1f5f9, 4);
    Sfx.play(def.cls === 'knife' ? 'slashHit' : 'punchHit', this.isPlayer ? 0.7 : 0.35, this.isPlayer ? null : this.pos);
  }

  /** returns true when it hit somebody */
  doMeleeHit() {
    const def = this.weapon;
    if (!def.melee || !this.alive) { this.stabWin = 0; return false; }
    const heavy = this.meleeHeavy;
    const range = heavy ? def.stabRange : def.range;
    const eye = _v1.set(this.pos.x, this.pos.y + this.height * 0.75, this.pos.z);
    let best = null, bestD = range;
    const head = false;               // (a melee hit is never a headshot: their ask, 2026-12-10. The Knife's backstab still is its big hit)
    for (const o of G.agents) {
      if (o === this || !o.alive || !Combat.canHurt(this, o)) continue;
      const c = _v2.set(o.pos.x, o.pos.y + o.height * 0.6, o.pos.z);
      const to = c.sub(eye);
      const d = to.length();
      if (d > bestD + 0.6) continue;
      to.normalize();
      if (to.dot(this.meleeDir) < (heavy ? 0.55 : 0.45)) continue;
      if (World.raycast(eye, to, d) < d - 0.4) continue;
      best = o; bestD = d;
    }
    if (!best) return false;
    let dmg = def.damage * (head ? def.head : 1), tag = null;
    if (heavy) {
      // backstab: the victim faces the same way as the line from us to them; otherwise a
      // stab is just a normal hit
      const vf = _v2.set(-Math.sin(best.bodyYaw), 0, -Math.cos(best.bodyYaw));
      const to = _v3.set(best.pos.x - this.pos.x, 0, best.pos.z - this.pos.z).normalize();
      if (vf.dot(to) > def.backstabDot) { dmg = def.backstab; tag = 'backstab'; }
    }
    const hp = _v3.set(best.pos.x, best.pos.y + best.height * 0.65, best.pos.z);
    best.vel.x += this.meleeDir.x * 6; best.vel.z += this.meleeDir.z * 6;
    Combat.damage(best, dmg, this, head, hp.clone(), def.id, this.meleeDir.clone(), tag);
    FX.sparks(hp, tag ? 0xff4040 : 0xffffff, tag ? 12 : 6);
    if (this.isPlayer && AdminTools.get('boom')) AdminTools.boom(hp, this, def.id);     // (Explosive Hands: admin.js)
    Sfx.play(tag ? 'backstab' : def.cls === 'knife' ? 'slashHit' : 'punchHit', this.isPlayer ? 1 : 0.5, this.isPlayer ? null : this.pos);
    if (tag && this.isPlayer) UI.toast('BACKSTAB!');
    return true;
  }

  // ---------------------------------------------------------------- grenades
  /* Hold to throw: the pin comes out ~0.1 s after the press and the fuse starts
     counting then. Keep holding to cook it (the arc shows where it lands);
     let go to throw. Hold past the fuse and it goes off in your hand. */
  beginThrow(quick) {
    const def = this.weapon;
    if (!def.throwable || this.nadeState || !this.utilReady(def.id)) return false;
    this.nadeState = 'pull'; this.nadeT = 0; this.nadeHeld = true; this.nadeQuick = !!quick;
    this.cookT = def.fuse; this.cooking = false;
    this.inspecting = 0; this.fireCd = 0.2;
    this.anim.play('upper', WEAPON_CLIPS.grenade.tpPull, { fade: 0.06, restart: true });
    if (VM.of(this)) VM.play('pull');
    return true;
  }

  /** G: pull the utility out and start the throw; letting go of G throws it. Afterwards you're
      back on what you held: G while already holding the utility keeps you on it */
  quickUtil() {
    const us = this.slotOf(3);
    if (!this.alive || this.unarmed || this.nadeState || us < 0) return false;
    const id = this.loadout[us];
    if (!this.utilReady(id)) { if (this.isPlayer) { Sfx.play('empty', 0.6); UI.flashSlot(us); } return false; }
    const back = this.slot;
    if (this.slot !== us) this.equip(us, true);
    this.quickReturn = back;
    this.equipT = 0; this.fireCd = 0;
    return this.beginThrow(true);
  }

  updateThrow(dt) {
    const def = this.weapon;
    this.nadeT += dt;
    if (this.nadeState === 'pull' || this.nadeState === 'cocked') {
      if (!this.cooking && (this.nadeState === 'cocked' || this.nadeT >= 0.1)) {
        this.cooking = true;
        Sfx.play('pin', this.isPlayer ? 0.8 : 0.3, this.isPlayer ? null : this.pos);
      }
      if (this.cooking) {
        const before = this.cookT;
        this.cookT -= dt;
        if (this.isPlayer && Math.ceil(before * 2) !== Math.ceil(this.cookT * 2)) Sfx.play('tick', 0.45);
        if (this.cookT <= 0) { this.explodeInHand(); return; }
      }
      if (this.nadeState === 'pull' && this.nadeT >= 0.32) {
        this.nadeState = 'cocked';
        this.anim.play('upper', WEAPON_CLIPS.grenade.tpCocked, { fade: 0.08 });
        if (VM.of(this)) VM.play('cocked');
      }
      if (this.nadeState === 'cocked' && !this.nadeHeld) this.releaseThrow();
    } else if (this.nadeState === 'release') {
      if (this.nadeT >= 0.42) this.finishThrow();
    }
  }

  /** where a throw starts and how fast it goes (the aim arc uses the very same numbers) */
  throwParams(outPos, outVel) {
    const def = this.weapon;
    const yaw = this.isPlayer ? G.cam.yaw : this.yaw, pitch = this.isPlayer ? G.cam.pitch : this.pitch;
    const dir = lookDir(yaw, pitch, _td);
    const eyeH = this.isPlayer ? PlayerCtl.eyeHeight : this.height * 0.85;
    const eye = _te.set(this.pos.x, this.pos.y + eyeH, this.pos.z);
    const right = _tr.set(Math.cos(yaw), 0, -Math.sin(yaw));
    outPos.copy(eye).addScaledVector(right, 0.28).addScaledVector(dir, 0.45);
    outPos.y -= 0.12;
    // never start inside a wall
    const off = _tr.copy(outPos).sub(eye);
    const len = off.length();
    if (len > 1e-4) {
      off.divideScalar(len);
      const hit = World.raycast(eye, off, len + 0.15);
      if (hit < len + 0.15) outPos.copy(eye).addScaledVector(off, Math.max(0, hit - 0.2));
    }
    outVel.copy(dir).multiplyScalar(def.throwSpeed || 20);
    outVel.y += 2.5;
    outVel.x += this.vel.x * 0.4; outVel.z += this.vel.z * 0.4;
  }

  releaseThrow() {
    const def = this.weapon;
    this.throwParams(_tp, _tv);
    const fuse = Math.max(0.05, this.cooking ? this.cookT : def.fuse);
    FX.throwNade(this, def.id, _tp, _tv, fuse);
    if (this.isPlayer) Net.fx({ k: 'nade', w: def.id, o: Net.vec(_tp), v: Net.vec(_tv), f: fuse });
    this.consumeUtil(def);
    this.nadeState = 'release'; this.nadeT = 0;
    this.anim.play('upper', WEAPON_CLIPS.grenade.tpRelease, { fade: 0.04, restart: true });
    Sfx.play('throw', this.isPlayer ? 1 : 0.4, this.isPlayer ? null : this.pos);
    if (VM.of(this)) VM.play('release');
    if (this.isPlayer) UI.onAmmo();
  }

  consumeUtil(def) {
    if (G.state === 'range' || (this.isPlayer && AdminTools.get('ammo'))) return;      // (Infinite Ammo: admin.js)
    if (def.recharge) this.utilCd[def.id] = def.recharge;
    else this.nades[def.id] = Math.max(0, (this.nades[def.id] || 0) - 1);
  }

  finishThrow() {
    this.nadeState = null;
    const id = this.weapon.id, quick = this.nadeQuick;
    this.nadeQuick = false;
    // you end up on what you held when the throw started. From the utility slot (a click, or G
    // while holding it) you keep holding the slot: another one ready is drawn; with none your
    // hands stay empty (the clock shows the recharge) and it comes out by itself when it's back.
    // G from another slot goes back to that slot. Bots go back to a gun.
    let back = quick ? this.quickReturn : this.slot;
    if (!this.isPlayer && back === 3 && !this.utilReady(id)) back = this.lastSlot !== 3 ? this.lastSlot : 0;
    if (back === this.slot) { if (this.utilReady(id)) this.equip(this.slot); else if (this.isPlayer) UI.onAmmo(); }
    else if (quick) this.returnFromQuick(back);
    else this.equip(back);
  }

  /** holding the utility slot with nothing to throw (thrown and recharging, or used up) */
  utilEmpty() { const d = WEAPON_DEFS[this.loadout[this.slot]]; return !!d && d.slot === 3 && !this.nadeState && !this.unarmed && !this.utilReady(d.id); }

  /** for the HUD clock while you hold them: the knife's stab and the utility's recharge.
      Unlike the end of a reload, these can't be skipped by switching. */
  cooldownProgress() {
    const def = this.weapon;
    if (def.cls === 'knife' && this.stabCd > 0) return { phase: 2, p: clamp(this.stabCd / def.stabCooldown, 0, 1) };
    if (def.recharge && this.utilEmpty()) return { phase: 2, p: clamp((this.utilCd[def.id] || 0) / def.recharge, 0, 1) };
    return null;
  }

  explodeInHand() {
    const def = this.weapon, quick = this.nadeQuick;
    this.handPos(_tp);
    this.consumeUtil(def);
    this.nadeState = null; this.nadeQuick = false;
    if (this.isPlayer) Net.fx({ k: 'nade', w: def.id, o: Net.vec(_tp), v: [0, 0, 0], f: 0.05 });   // the others see it go off in your hand
    Combat.detonate({ owner: this, id: def.id, def, pos: _tp.clone() });
    if (this.alive) { this.nadeQuick = quick; this.finishThrow(); }   // as after a throw: you end up on what you held
  }

  handPos(out) {
    if (this.rig.root.visible) {
      this.rig.root.updateMatrixWorld(true);
      return this.rig.joints.RightGrip.getWorldPosition(out);
    }
    return out.set(this.pos.x, this.pos.y + this.height * 0.75, this.pos.z);
  }

  muzzleWorld(out) {
    if (this.muzzle && this.rig.root.visible) {
      this.rig.root.updateMatrixWorld(true);
      return this.muzzle.getWorldPosition(out);
    }
    const r = _v2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    return out.set(this.pos.x, this.pos.y + this.height * 0.68, this.pos.z).addScaledVector(r, 0.4).addScaledVector(lookDir(this.yaw, this.pitch, _v1), 0.9);
  }

  // ---------------------------------------------------------------- movement
  /** fresh = Space was just pressed (holding Space keeps hopping, but air jumps need a fresh press) */
  jump(fresh) {
    if (!this.alive || this.frozen) return;          // frozen: before the round starts (and in a menu), no jumping
    const jk = this.jumpK();
    if (!(jk > 0)) return;                            // (a map's script: JumpHeight 0)
    // (a slide jump is off the floor: a slide carried off a ledge is in the air, where only an air jump goes)
    if (this.sliding && (this.grounded || this.airTime < 0.12)) {
      if (!fresh) return;
      if (!World.boxFree(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS - 0.02, STAND_HEIGHT)) return;
      this.sliding = false; this.crouching = false; this.slideCooldown = SLIDE_COOLDOWN; this.height = STAND_HEIGHT;
      const run = this.runSpeed();                    // heavy guns slide-jump slower, knife faster
      // jump early in the slide for the most (~1.12x what it had, up to SLIDE_JUMP_MAX); late, the speed is mostly
      // gone. Faster than that already (down a ramp), the jump keeps what the slide had
      const boost = Math.max(this.slideSpeed, clamp(this.slideSpeed * 1.12, run * 1.15, run * SLIDE_JUMP_MAX));
      this.vel.x = this.slideDir.x * boost; this.vel.z = this.slideDir.z * boost; this.vel.y = JUMP_VEL * 1.04 * jk;
      this.grounded = false;
      Sfx.play('jump', this.isPlayer ? 0.7 : 0.3, this.isPlayer ? null : this.pos);     // a jump, not the double jump
      return;
    }
    if (this.grounded) {
      if (this.crouching) {
        if (!World.boxFree(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS - 0.02, STAND_HEIGHT)) return;
        this.crouching = false; this.height = STAND_HEIGHT;
      }
      this.vel.y = JUMP_VEL * jk; this.grounded = false;
      if (this.isPlayer) Sfx.play('jump', 0.6);
      return;
    }
    // the double jump: only a weapon that has one (the Fists, the Bow, the Daggers; nothing else jumps in the
    // air, not even after a grenade blast: their rule, 2026-12-08), and each has its own, once till you land
    // (their ask, 2026-12-14: "bow has one air jump dagger can also jump in the air once"; Rivals' way, where
    // the three together make a quadruple jump): jump with one, switch to another and jump again. A blast
    // never gives one back (their rule, 2026-12-14). It gives no speed: the speed you have, turned the way
    // you face (their call, 2026-12-14: "double jump not just pure increase player's speed ... just keep
    // player's speed in air and just change the direction to player's facing"). Holding keys, the way they
    // point from where you face (W: straight where you look); none, straight where you look. Rising faster
    // than a jump (a blast) keeps the climb. Landing from it doesn't cut the speed (update)
    if (fresh && this.canAirJump()) {
      if (this.sliding) {                             // (slid off a ledge: the air jump takes over from the slide)
        if (!World.boxFree(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS - 0.02, STAND_HEIGHT)) return;
        this.sliding = false; this.slideCooldown = SLIDE_COOLDOWN; this.height = STAND_HEIGHT;
      }
      this.airUsed.add(this.weapon.id);
      this.djAir = true;
      this.vel.y = Math.max(this.vel.y, AIR_JUMP_VEL * jk);
      const hs = Math.hypot(this.vel.x, this.vel.z), keys = this.wish.lengthSq() > 0.01;
      const dx = keys ? this.wish.x : -Math.sin(this.yaw), dz = keys ? this.wish.z : -Math.cos(this.yaw), dl = Math.hypot(dx, dz) || 1;
      this.vel.x = dx / dl * hs; this.vel.z = dz / dl * hs;
      FX.ring(this.pos, 0xffffff, 0.36, 3.8);
      Sfx.play('airjump', this.isPlayer ? 0.9 : 0.35, this.isPlayer ? null : this.pos);
    }
  }

  /** in the air: the weapon in hand still has its air jump (Agent.jump) */
  canAirJump() { return !this.grounded && !this.unarmed && !!this.weapon.airJump && !this.airUsed.has(this.weapon.id); }

  /** how fast this body runs: the weapon in hand's speed (heavy guns slower, the knife faster), an admin's boost */
  runSpeed() { return RUN_SPEED * this.walkK() * (this.unarmed ? 1 : this.speedMul) * (this.isPlayer ? AdminTools.boost() : 1); }
  /** its WalkSpeed and its jump as so many times the game's own: what a script gave its Humanoid (rbx_game.js: ws, jp), else the
      map's (Rules) */
  walkK() { return this.ws === undefined || this.ws === null ? Rules.walk : this.ws; }
  jumpK() { return this.jp === undefined || this.jp === null ? Rules.jump : this.jp; }

  /** slide on the ground. Running, it goes the way you're going. Given faceYaw (the slide key; not
      bots, not the easy-slide crouch key) it also starts from standing still (2026-12-08, their
      ask): toward the keys you hold as you press it, otherwise where you face */
  trySlide(faceYaw) {
    if (!this.alive || this.sliding || !this.grounded || this.slideCooldown > 0 || this.frozen) return false;
    const hs = Math.hypot(this.vel.x, this.vel.z), still = hs < SLIDE_RUN_THRESHOLD, keys = this.wish.lengthSq() > 0.01;
    if (still && faceYaw === undefined) return false;
    this.sliding = true; this.crouching = false; this.height = SLIDE_HEIGHT;
    if (!still) this.slideDir.set(this.vel.x, 0, this.vel.z).normalize();
    else if (keys) this.slideDir.set(this.wish.x, 0, this.wish.z).normalize();
    else this.slideDir.set(-Math.sin(faceYaw), 0, -Math.cos(faceYaw));
    // 1.6x a run; a slide started right as you land carries the speed you came down with
    // (landing alone loses it), up to the slide-jump top speed. Coming down faster than that
    // already (a slide jump out of a slide down a ramp, a blast's throw), it keeps what you
    // had, up to SLIDE_TOP
    const run = this.runSpeed();
    const carry = this.landT > 0 ? Math.max(hs, this.landHs) : hs;
    let sp = clamp(carry * 1.05, run * SLIDE_BOOST, run * SLIDE_JUMP_MAX);
    if (carry > sp) sp = Math.min(carry, run * SLIDE_TOP);
    this.slideSpeed = sp;
    this.vel.x = this.slideDir.x * sp; this.vel.z = this.slideDir.z * sp;      // (from here it's the body's own: update)
    Sfx.playTag('slide' + this.id, 'slide', this.isPlayer ? 0.9 : 0.3, this.isPlayer ? null : this.pos);
    this.slideSnd = true;                 // update() cuts it off when the slide ends
    return true;
  }

  /** C: crouch while held */
  setCrouch(down) {
    if (!this.alive || this.sliding) return;
    if (down && !this.crouching) { this.crouching = true; this.height = CROUCH_HEIGHT; }
    else if (!down && this.crouching && World.boxFree(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS - 0.02, STAND_HEIGHT)) {
      this.crouching = false; this.height = STAND_HEIGHT;
    }
  }

  /** controllers set this.wish (world XZ direction, length 0..1) before calling update */
  update(dt, frozen) {
    // (a map's script: told where to walk (Humanoid:MoveTo), or kept where it is (its HumanoidRootPart Anchored): rbx_game.js)
    if (this.goal && RbxGame.steer(this, dt) && this.mapRig) frozen = false;
    if (this.held) frozen = true;
    this.frozen = !!frozen;
    // the slide's sound lasts only as long as the slide (jumped out of, ran out, died, respawned)
    if (this.slideSnd && (!this.sliding || !this.alive)) { this.slideSnd = false; Sfx.stop('slide' + this.id); }
    if (!this.alive) { this.deadT += dt; return; }
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.stabCd = Math.max(0, (this.stabCd || 0) - dt);
    this.equipT = Math.max(0, this.equipT - dt);
    if (this.blastT > 0) this.blastT -= dt;
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    this.muzzleT -= dt;
    this.stepKick(dt);
    this.flashT = Math.max(0, this.flashT - dt);
    for (const k in this.utilCd) if (this.utilCd[k] > 0) this.utilCd[k] = Math.max(0, this.utilCd[k] - dt);
    if (this.dups) for (const k in this.dups) { const c = this.dups[k]; if (c.cd > 0) c.cd = Math.max(0, c.cd - dt); }     // (a kept copy's recharge goes on)
    // you, holding the utility slot empty-handed: the next one comes out by itself once it's back
    const empty = this.isPlayer && this.utilEmpty();
    if (this.utilWasEmpty && !empty && this.weapon.slot === 3 && !this.nadeState && !this.unarmed) this.equip(this.slot);
    this.utilWasEmpty = empty;
    if (this.inspecting > 0) this.inspecting = Math.max(0, this.inspecting - dt);
    if (this.rl) this.updateReload(dt);
    if (this.drawing) this.drawT += dt;
    if (this.burstLeft > 0) this.updateBurst(dt);
    // a knife stab that misses keeps looking for 0.3 s more (the lunge), so a backstab
    // lands as you slip in behind someone, not only on one exact frame
    if (this.meleeT > 0) { this.meleeT -= dt; if (this.meleeT <= 0 && !this.doMeleeHit()) { this.meleePart(); if (this.meleeHeavy) this.stabWin = 0.3; } }
    else if (this.stabWin > 0) { this.stabWin -= dt; if (this.doMeleeHit()) this.stabWin = 0; }
    if (this.quickBackT > 0) {
      this.quickBackT -= dt;
      // (Quick Attack Keeping, Settings: still holding the key, you keep it)
      if (this.quickBackT <= 0 && this.weapon.slot === 2 && !(this.isPlayer && PlayerCtl.keepQuick())) this.returnFromQuick(this.quickReturn);
    }
    if (this.nadeState) this.updateThrow(dt);
    if (!this.alive) return;

    if (this.landT > 0) this.landT -= dt;
    if (frozen) { this.vel.x = 0; this.vel.z = 0; this.wish.set(0, 0, 0); }
    if (this.sliding) {
      /* the slide is the body's own (their ask, 2026-12-16: "if player release slide the player should keep sliding
         until it end and if player slide down ramp they should keep sliding and after ramp should slide even more
         like physic"): what it's doing goes on, keys held or not (letting go used to kill it), the floor slowing it.
         On a ramp gravity pulls it down the slope, so down one it speeds up (and goes on past the foot faster than it
         came) and up one it slows. The keys only steer it. It's the body's speed (vel), so whatever else moves the
         body moves the slide: a wall takes what goes into it (along one it goes on, head on it's over), a punch adds
         its push, frozen (above) stops it */
      const keys = this.wish.lengthSq() > 0.01, run = this.runSpeed();
      let vx = this.vel.x, vz = this.vel.z, sp = Math.hypot(vx, vz);
      if (keys && sp > 1e-3) {
        const t = Math.min(1, dt * 1.4), dx = vx / sp + (this.wish.x - vx / sp) * t, dz = vz / sp + (this.wish.z - vz / sp) * t, dl = Math.hypot(dx, dz);
        if (dl > 1e-4) { vx = dx / dl * sp; vz = dz / dl * sp; }
      }
      if (this.grounded) {
        // (a slope of angle a: gravity's pull along it is g sin a, which is g sin a cos a across the ground, down it;
        // the floor's friction goes with the weight on it, cos a, so cos² a across the ground. On the flat there's no
        // pull and all of the friction)
        const s = World.slopeAt(this.pos.x, this.pos.y, this.pos.z, _slope), c2 = 1 / (1 + s.x * s.x + s.z * s.z);
        vx += s.x * GRAVITY * Rules.grav * c2 * dt; vz += s.z * GRAVITY * Rules.grav * c2 * dt;
        sp = Math.hypot(vx, vz);
        const k = sp > 1e-4 ? Math.max(0, sp - SLIDE_FRICTION * c2 * dt) / sp : 0;
        vx *= k; vz *= k; sp *= k;
      }
      if (sp > run * SLIDE_TOP) { const k = run * SLIDE_TOP / sp; vx *= k; vz *= k; sp *= k; }
      this.vel.x = vx; this.vel.z = vz; this.slideSpeed = sp;
      if (sp > 1e-3) this.slideDir.set(vx / sp, 0, vz / sp);
      this.dustT -= dt;
      if (this.grounded && this.dustT <= 0) { FX.dust(this.pos); this.dustT = 0.05; }
      // over: on the floor, down to about a run with keys held (you run on from it), or nearly stopped with none; in
      // the air (carried off a ledge) only a wall slows it
      if (sp <= (this.grounded && keys ? run * SLIDE_END_RUN : SLIDE_MIN_SPEED)) {
        this.sliding = false; this.slideCooldown = SLIDE_COOLDOWN;
        if (!this.wantCrouch && World.boxFree(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS - 0.02, STAND_HEIGHT)) { this.crouching = false; this.height = STAND_HEIGHT; }
        else { this.crouching = true; this.height = CROUCH_HEIGHT; }
      }
    } else if (!frozen) {
      const sp = (this.crouching ? CROUCH_SPEED : RUN_SPEED) * this.walkK() * (this.unarmed ? 1 : this.speedMul) * (this.isPlayer ? AdminTools.boost() : 1) * (this.ads > 0.5 ? 0.72 : 1);
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (this.grounded) {
        // faster than a run (landed from a slide-jump / blast): bleed it off instead of snapping,
        // so a jump straight off the landing keeps the speed
        // (on a part that carries whoever stands on it (its AssemblyLinearVelocity, a script's: Roblox's conveyor): with it)
        const k = Math.min(1, (hs > sp + 0.5 ? 5 : 16) * dt), on = this.belt;
        this.vel.x += (this.wish.x * sp + (on ? on.x : 0) - this.vel.x) * k;
        this.vel.z += (this.wish.z * sp + (on ? on.z : 0) - this.vel.z) * k;
      } else {
        // air: you keep your speed (Rivals' momentum; their ask, 2026-12-09). The keys steer it the
        // way they point at the fastest you've gone since leaving the ground (a turn that dips it
        // comes back up), a run's at least. With none held you stop, as a Roblox character does in
        // the air (their ask, 2026-12-14: it flew on as it was going); a blast still throws you first
        this.airSpeed = this.hitWall ? hs : Math.max(this.airSpeed || 0, hs);     // (a wall you hit takes it)
        if (this.wish.lengthSq() > 0.01) {
          const m = Math.max(sp, this.airSpeed), k = Math.min(1, 6 * dt);
          this.vel.x += (this.wish.x * m - this.vel.x) * k;
          this.vel.z += (this.wish.z * m - this.vel.z) * k;
        } else if (!(this.blastT > 0) && hs > 1e-4) {
          const k = Math.max(0, hs - AIR_BRAKE * dt) / hs;
          this.vel.x *= k; this.vel.z *= k;
          this.airSpeed = hs * k;            // (what you had is gone: keys again start from a run's)
        }
      }
    }
    this.hitWall = false;
    this.landSpeed = 0;
    const wasGrounded = this.grounded;
    if (this.held) this.vel.set(0, 0, 0); else World.stepCharacter(this, dt);
    if (this.grounded) { if (this.airUsed.size) this.airUsed.clear(); this.airTime = 0; this.airSpeed = 0; } else this.airTime += dt;
    if (!wasGrounded && this.grounded && !this.sliding) {
      // landing loses most of the speed above a run, so hopping doesn't keep a slide jump's
      // speed going; sliding straight away carries it on (trySlide reads landHs). Down from a double
      // jump it isn't cut: the ground bleeds it off over a moment (update), so it carries on
      const hs = Math.hypot(this.vel.x, this.vel.z), sp = this.runSpeed();
      this.landHs = hs; this.landT = 0.15;
      if (hs > sp && !this.djAir) { const k = (sp + (hs - sp) * 0.35) / hs; this.vel.x *= k; this.vel.z *= k; }
    }
    if (this.grounded) this.djAir = false;
    if (!wasGrounded && this.grounded && this.landSpeed > 13) Sfx.play('land', this.isPlayer ? 0.7 : 0.25, this.isPlayer ? null : this.pos);
  }

  /** footsteps: one every STEP_LEN on the ground, left and right in turn (quiet when crouched).
      Other online players' games run their jumps and landings, so those are heard from here. */
  stepSounds(dt) {
    const mine = this.isPlayer, at = mine ? null : this.pos;
    if (this.kind === 'remote') {
      if (this._gnd && !this.grounded && this.vel.y > 4) Sfx.play('jump', 0.5, at);
      if (!this._gnd && this.grounded && this._fall > 13) Sfx.play('land', 0.3, at);
      this._fall = this.grounded ? 0 : Math.max(this._fall || 0, -this.vel.y);
      this._gnd = this.grounded;
    }
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (!this.alive || this.netHidden || !this.grounded || this.sliding || hs < 2) { this.stepD = STEP_LEN * 0.55; return; }
    this.stepD = (this.stepD || 0) + hs * dt;
    if (this.stepD < STEP_LEN) return;
    this.stepD -= STEP_LEN;
    this.stepLeft = !this.stepLeft;
    Sfx.play(this.stepLeft ? 'stepL' : 'stepR', (mine ? 0.45 : 0.55) * (this.crouching ? 0.35 : 1), at);
  }

  // ---------------------------------------------------------------- third-person animation
  animate(dt, showBody) {
    const root = this.rig.root;
    root.visible = this.alive && showBody !== false;
    if (!root.visible && !this.alive) return;
    this.stepSounds(dt);
    root.position.copy(this.pos);
    root.rotation.y = this.bodyYaw;
    const a = this.anim;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    let base = 'idle', speed = 1, fade = 0.2;
    if (this.sliding) base = 'slide';
    else if (!this.grounded && this.airTime > 0.1) { base = this.vel.y > 1.5 ? 'jump' : 'fall'; fade = 0.12; }
    else if (this.crouching) { base = hs > 0.6 ? 'crouchwalk' : 'crouch'; speed = hs > 0.6 ? clamp(hs / 4.5, 0.6, 1.6) : 1; }
    else if (hs > 0.7) {
      if (hs > 7) { base = 'run'; speed = clamp(hs / 10.4, 0.7, 1.4); }
      else { base = 'walk'; speed = clamp(hs / 5, 0.5, 1.4); }
    } else if (this.emote) base = this.emote;
    if (base !== 'idle' && this.emote && base !== this.emote) this.emote = null;
    const cur = a.current('base');
    if (!cur || cur.clip.name !== base) a.play('base', base, { fade, speed });
    else cur.speed = speed;
    const def = this.weapon;
    const up = a.current('upper');
    const armed = !(this.kind === 'npc' || this.unarmed || this.emote);
    // dancing puts the gun away (it would stick out of a waving hand); it's back when the dance stops
    const stow = !!this.emote;
    if (this.weaponAtt && this.weaponAtt.stowed !== stow) { this.weaponAtt.stowed = stow; for (const o of this.weaponAtt.objects) o.visible = !stow; }
    if (!armed) { if (up) a.stop('upper', 0.25); }
    else if (!up) a.play('upper', WEAPON_CLIPS[def.id].tp, { fade: 0.2 });
    a.update(dt);
    a.apply();
    if (armed && def.proj && this.weaponAtt) {
      ammoLook(this.weaponAtt, def, this.ammo[def.id] || 0, this.rl);
      if (def.charge) Bow.pose(this.weaponAtt, this.rig.joints.GunPin);
    }
    if (armed) {
      const p = clamp(this.pitch, -1.2, 1.2);
      _q1.setFromAxisAngle(AXIS_X, p * 0.62);
      this.rig.joints.UpperTorso.quaternion.premultiply(_q1);
      _q1.setFromAxisAngle(AXIS_X, p * 0.3);
      this.rig.joints.Head.quaternion.premultiply(_q1);
      // a shot: the arms thrown up with the gun's climb, the shoulders rocked back, the head steadied (tpKick)
      const kk = Math.min(1.4, this.recoilKick);          // (shots stacked faster than any gun fires: no further)
      if (kk && !def.melee) {
        _q1.setFromAxisAngle(AXIS_X, kk * 0.3);
        this.rig.joints.RightUpperArm.quaternion.premultiply(_q1);
        this.rig.joints.LeftUpperArm.quaternion.premultiply(_q1);
        _q1.setFromAxisAngle(AXIS_X, kk * 0.09);
        this.rig.joints.UpperTorso.quaternion.premultiply(_q1);
        _q1.setFromAxisAngle(AXIS_X, -kk * 0.05);
        this.rig.joints.Head.quaternion.premultiply(_q1);
      }
    }
    if (this.bend) Assets.bendRig(this.rig, this.bend);          // (a Motor6D of theirs that a script, or the Map Studio, has changed: rbx_game.js, rigs.js)
    if (this.flash) {
      this.flash.visible = this.muzzleT > 0;
      if (this.flash.visible) flashLook(this.flash);
    }
  }

  say(text) { Bubbles.say(this, text); }

  destroy() {
    World.scene.remove(this.rig.root);
    detachWeapon(this.weaponAtt);
    if (this.tagEl) this.tagEl.remove();
    Bubbles.clear(this);
    const i = G.agents.indexOf(this);
    if (i >= 0) G.agents.splice(i, 1);
  }
}

/* =====================================================================
   Combat — hits, damage, kills, explosions
   ===================================================================== */
const Combat = {
  onKill: [],     // listeners (victim, killer, weaponId, head, tag)
  onDamage: [],   // listeners (victim, dmg, attacker)
  ffa: false,
  canHurt(a, b) {
    if (!a || b.invulnerable || b.netHidden) return false;
    if (a === b) return false;
    if (b.kind === 'npc') return false;
    // (the lobby: online, your weapons there (an admin's: admin.js) hurt the others in it, the server keeping
    // everyone's health (server.js lobbyHit); offline, its people can't be hurt)
    if (b.mapRig) return true;              // (a map's Rig, from the Map Studio: anyone can shoot it, the lobby too. rigs.js)
    if (G.state === 'lobby') return !!Net.online && a === G.player && b.kind === 'remote' && b.ctx === 'lobby';
    if (b.kind === 'dummy') return true;
    if (this.ffa) return true;
    return a.team !== b.team;
  },
  /** every enemy along the ray up to the first wall, nearest first (sniper pierce) */
  hitscanAll(shooter, o, d, range) {
    const wall = World.raycast(o, d, range);
    const list = [];
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (const a of G.agents) {
      if (!a.alive || a === shooter || !this.canHurt(shooter, a)) continue;
      const r = a.sliding ? 0.7 : 0.58, h = a.height + 0.05;
      let t1 = (a.pos.x - r - o.x) * ix, t2 = (a.pos.x + r - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (a.pos.y - o.y) * iy; t2 = (a.pos.y + h - o.y) * iy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (a.pos.z - r - o.z) * iz; t2 = (a.pos.z + r - o.z) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= tmin && tmin > 0.05 && tmin < wall) list.push({ agent: a, dist: tmin, head: o.y + d.y * tmin >= a.pos.y + h - 0.66 });
    }
    list.sort((x, y) => x.dist - y.dist);
    return { list, wall };
  },
  /** hitscan against agents and the world; returns {agent, dist, head} */
  hitscan(shooter, o, d, range) {
    const wd = World.raycast(o, d, range);
    let best = null, bestT = wd, head = false;
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (const a of G.agents) {
      if (!a.alive || a === shooter || !this.canHurt(shooter, a)) continue;
      const r = a.sliding ? 0.7 : 0.58, h = a.height + 0.05;
      let t1 = (a.pos.x - r - o.x) * ix, t2 = (a.pos.x + r - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (a.pos.y - o.y) * iy; t2 = (a.pos.y + h - o.y) * iy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (a.pos.z - r - o.z) * iz; t2 = (a.pos.z + r - o.z) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= tmin && tmin > 0.05 && tmin < bestT) {
        bestT = tmin; best = a;
        const hy = o.y + d.y * tmin;
        head = hy >= a.pos.y + h - 0.66;
      }
    }
    return { agent: best, dist: bestT, head };
  },
  damage(victim, amount, attacker, head, hitPos, weaponId, dir, tag) {
    if (!victim.alive || amount <= 0) return;
    if (victim.isPlayer && AdminTools.get('god')) return;                          // (Invincibility: admin.js)
    if (attacker && attacker.isPlayer && victim !== attacker && AdminTools.get('ohko')) amount = Math.max(amount, ADM_OHKO, Number.isFinite(victim.hp) ? victim.hp || 0 : 0);   // (OHKO: 999)
    // a critical hit (its number, marker and sound): a headshot, a backstab, an RPG's rocket right on them (their
    // ask, 2026-12-14: "RPG body shot is always critical shot so it should show like critical shot damage number")
    const crit = head || tag === 'backstab' || tag === 'direct';
    if (G.state === 'spec') return;           // watching a match: the server says who's hurt (Spec.netDamage)
    if (G.state === 'match' && Match.phase !== 'fight') return;
    // (FFA: someone just back up, behind their shield (their ask, 2026-12-14): nothing hurts them, and whoever hit them
    // sees "IMMUNE", white, where the number would be. Online the hit still goes to the server, which keeps the shields)
    if (G.state === 'match' && this.ffa && victim.shieldT > 0) {
      if (attacker === G.player && victim !== attacker) {
        if (Match.net && victim.kind === 'remote') Net.hit(victim, amount, head, weaponId, tag);
        DmgNumbers.immune(victim);
        Sfx.play('immune', 0.7);
      }
      return;
    }
    if (G.state === 'match' && Match.net) {
      // online: the server keeps everyone's health. Only your own hits on the others go to it
      // (their games send theirs); what it says back (Match.netDamage / netKill) is what counts.
      // The hit marker and damage number show at once.
      if (attacker === G.player && victim.kind === 'remote') {
        Net.hit(victim, amount, head, weaponId, tag);
        UI.hitmarker(crit, false);
        FX.hitFlash(victim);
        Sfx.play(crit ? 'headshot' : 'hit', 0.9);   // a critical hit (as the marker)
        if (hitPos) DmgNumbers.show(victim, hitPos, amount, crit);
      }
      return;
    }
    if (G.state === 'lobby' && Net.online && (victim.kind === 'remote' || victim === G.player)) {
      // the lobby, online: the server keeps its health too (server.js lobbyHit, Lobby.netDamage / netKill); your
      // hits on the others go to it, the marker and the number at once
      if (attacker === G.player && victim.kind === 'remote') {
        Net.hit(victim, amount, head, weaponId, tag);
        UI.hitmarker(crit, false);
        FX.hitFlash(victim);
        Sfx.play(crit ? 'headshot' : 'hit', 0.9);
        if (hitPos) DmgNumbers.show(victim, hitPos, amount, crit);
      }
      return;
    }
    victim.hp = Math.max(0, victim.hp - amount);
    victim.lastHitBy = attacker;
    victim.taken += amount;
    if (attacker && attacker !== victim) { attacker.damage += amount; victim.hitters.add(attacker); }
    if (attacker && attacker.isPlayer && attacker !== victim) {
      UI.hitmarker(crit, victim.hp <= 0);
      FX.hitFlash(victim);
      Sfx.play(crit ? 'headshot' : 'hit', 0.9);   // a critical hit (as the marker)
      if (hitPos) DmgNumbers.show(victim, hitPos, amount, crit);
    }
    if (victim.isPlayer) { UI.hurt(amount, attacker); Sfx.play('hurt', 0.5); }
    for (const f of this.onDamage) f(victim, amount, attacker);
    if (victim.hp <= 0) this.kill(victim, attacker, weaponId, head, dir, tag);
  },
  kill(victim, killer, weaponId, head, dir, tag) {
    victim.alive = false;
    victim.deaths++;
    victim.reloadT = 0; victim.rl = null; victim.nadeState = null; victim.drawing = false; victim.burstLeft = 0;
    Sfx.stop('wpn' + victim.id);          // a reload cut short by dying goes quiet too
    // blown up by a grenade: the parts fly with the blast
    const blast = victim.blastT > 0 && victim.blastImpulse;
    // (the killer's finisher for that weapon, if they have one on it: charms.js)
    FX.gib(victim, blast ? victim.blastImpulse : (dir ? _v1.copy(dir).multiplyScalar(6) : null), blast ? 1.6 : 0.6, killer && killer !== victim ? Progress.finFor(killer, weaponId) : null, killer);
    victim.rig.root.visible = false;
    Sfx.play('die', victim.isPlayer ? 0.9 : 0.5, victim.isPlayer ? null : victim.pos);
    if (killer && killer !== victim) { killer.kills++; killer.roundKills++; if (killer.isPlayer) Sfx.play('kill', 0.8); }
    const helped = [...victim.hitters].filter(h => h !== killer && h !== victim);     // (their assists: FFA's points too)
    for (const h of helped) h.assists++;
    victim.hitters.clear();
    for (const f of this.onKill) f(victim, killer, weaponId, head, tag, helped);
  },
  detonate(g) {
    const def = g.def;
    const p = g.pos;
    if (def.flash) {
      FX.explosion(p, 3, true);
      Sfx.play('flash', 1, p);
      for (const a of G.agents) {
        if (!a.alive) continue;
        const eye = _v1.set(a.pos.x, a.pos.y + (a.isPlayer ? PlayerCtl.eyeHeight : a.height * 0.88), a.pos.z);
        const to = _v2.copy(p).sub(eye);
        const d = to.length();
        if (d > def.radius) continue;
        to.normalize();
        if (d > 0.5 && World.raycast(eye, to, d) < d - 0.3) continue;
        // in view it blinds you the full 3 s (their ask, 2026-12-09), far off a little less. Not looking at
        // it: nothing at all (their ask, 2026-12-10; it was a quarter, as Rivals'). Yours: is it on your
        // screen (the camera's own view: all of it out to near the edges, fading to nothing just past
        // them). A bot: within ~40 degrees of where it looks, nothing past 60. Then it clears (UI)
        let inView;
        if (a.isPlayer) {
          const v = _v3.copy(p).project(World.camera), m = Math.max(Math.abs(v.x), Math.abs(v.y));
          inView = v.z < 1 ? clamp((1.05 - m) / 0.3, 0, 1) : 0;
        } else inView = clamp((lookDir(a.yaw, a.pitch, _v3).dot(to) - 0.5) / 0.26, 0, 1);
        if (inView <= 0) continue;
        const amt = inView * clamp(1.25 - d / def.radius * 0.5, 0.75, 1);
        a.flashT = Math.max(a.flashT, def.flash * amt + FLASH_FADE * 0.5);     // (a bot sees again halfway through the fade)
        // (yours blinding an enemy in a match: the Flashbang's contract)
        if (g.owner && g.owner.isPlayer && G.state === 'match' && !Net.ps && amt >= 0.35 && a.kind !== 'dummy' && this.canHurt(g.owner, a)) { UI.wst(g.id).k++; Progress.conTick(g.id, 'e'); }
        if (a.isPlayer) { UI.flashbang(def.flash * amt); Sfx.play('ring', clamp(amt, 0.3, 1)); }   // your ears ring
      }
      return;
    }
    FX.explosion(p, def.radius * 0.55, false);
    Sfx.play('boom', 1, p);
    if (G.player) {
      const near = clamp(1 - G.player.pos.distanceTo(p) / 28, 0, 1);
      PlayerCtl.shake(near * 0.7);
      PlayerCtl.impact(near * 0.05, (Math.random() < 0.5 ? -1 : 1) * near * 0.06, 0.35);   // blast jolt
    }
    Physics.blast(p, def.radius);          // (and the parts that aren't Anchored: their ask, 2026-12-22)
    // everyone in range gets thrown (you and teammates too: grenade jumps, rocket jumps), but only
    // enemies take damage — a grenade never hurts its thrower or their team. skip: a rocket's direct hit
    // (they took its full damage already: projectiles.js)
    for (const a of G.agents) {
      if (!a.alive || a === g.spare || (g.only && a !== g.only)) continue;      // (the lobby's walkers too: thrown, never hurt (canHurt). Their call, 2026-12-14: 'it should be blowing anyone')
      const c = _v1.set(a.pos.x, a.pos.y + a.height * 0.5, a.pos.z);
      const d = c.distanceTo(p);
      if (d > def.radius) continue;
      const to = _v2.copy(c).sub(p);
      to.y = Math.max(to.y, 0.35);
      to.normalize();
      if (d > 0.6 && World.raycast(p, to, d) < d - 0.4) continue;
      const k = 1 - d / def.radius;
      if (a.kind !== 'dummy' || !a.mover) {
        // a grenade at your feet throws you about 30 studs up (matched to the owner's video)
        a.vel.x += to.x * 22 * k; a.vel.z += to.z * 22 * k;
        a.vel.y = Math.max(a.vel.y, 0) + 8 + 24 * k;
        a.grounded = false; a.airTime = 0.2;
        // (no air jump back: one used stays used till they land, blast or not. Their bug, 2026-12-14: "player
        // can double jump again on same weapon if just get blow up in air")
        if (a.sliding) { a.sliding = false; a.height = STAND_HEIGHT; }
      }
      a.blastImpulse = (a.blastImpulse || new THREE.Vector3()).set(to.x * 16, 10 + 8 * k, to.z * 16);
      a.blastT = 0.3;
      // the same 75 anywhere in the blast (their ask, 2026-12-09; it went from 75 at the middle down
      // to 19 at the edge). The throw above still gets weaker further out
      if (a !== g.owner && a !== g.skip && this.canHurt(g.owner, a)) this.damage(a, def.damage, g.owner, false, c.clone(), g.id, to.clone());
    }
  }
};
