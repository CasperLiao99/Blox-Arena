/* =====================================================================
   weapon_defs.js — stats + which Blender clips each weapon uses.
   slot: 0 primary, 1 secondary, 2 melee, 3 utility
   speedMul: movement speed while holding it (1 = normal)
   Spreads are cone half-angles in degrees.
   ===================================================================== */
'use strict';

const SLOT_NAMES = ['PRIMARY', 'SECONDARY', 'MELEE', 'UTILITY'];

const WEAPON_DEFS = {
  // Numbers from the RIVALS wiki (robloxrivals.fandom.com, Dec 2026): damage / headshot,
  // fire cooldown, magazine / reserve, reload, equip time, spread, move speed. Distances in
  // the game are half the wiki's studs (1 stud = 0.5 units). falloff: [full damage until,
  // lowest from, lowest fraction].
  ak: {
    id: 'ak', name: 'AK-47', slot: 0, cls: 'rifle', model: 'ak', auto: true,
    cooldown: 0.1, damage: 12, head: 1.25, falloff: [25, 100, 0.45], mag: 20, reserve: 100, reload: 1.56, equip: 0.5,
    // their ask (2026-12-09): the AK must hit what you aim at. recoil (ours, not the wiki's: how far
    // each shot lifts the view, in radians, which comes back down once you stop, player.js) 0.012 ->
    // 0.004, and the hip-fire spread 1.0 -> 0.6 degrees (the wiki's 1.0 scattered a spray off a head)
    spread: 0.6, adsSpread: 0.1, range: 200, recoil: 0.004, adsFov: 0.78, speedMul: 1.0, sound: 'ak',
    blurb: 'Full-auto. Steady at range.'
  },
  shotgun: {
    id: 'shotgun', name: 'Shotgun', slot: 0, cls: 'rifle', model: 'shotgun', auto: false,
    cooldown: 0.7, damage: 8, pellets: 10, head: 1.5, falloff: [5, 20, 0.5625], mag: 7, reserve: 35, equip: 0.75,
    shells: { start: 0.28, each: 0.42, at: 0.22, end: 0.48 },
    spread: 6.5, adsSpread: 4.9, range: 60, recoil: 0.05, adsFov: 0.88, speedMul: 1.0, sound: 'shotgun',
    blurb: 'Ten pellets. Loads one shell at a time.'
  },
  sniper: {
    id: 'sniper', name: 'Sniper', slot: 0, cls: 'rifle', model: 'sniper', auto: false,
    cooldown: 1.5, damage: 50, head: 3, mag: 4, reserve: 12, reload: 1.8, equip: 1.15,
    spread: 15, adsSpread: 0, range: 400, recoil: 0.07, adsFov: 0.45, scope: true, pierce: true, speedMul: 0.8, sound: 'sniper',
    blurb: '150 to the head. Scope in; hip shots go wild.'
  },
  // their ask (2026-12-14): the RPG, the Bow and the Daggers, from the same wikis (robloxrivals.fandom.com
  // and .miraheze.org): what they fire flies (projectiles.js). proj: its speed (units/s: the RPG's rocket is
  // Rivals' 100 studs/s), how much it drops (an arrow, a dagger; the rocket "just straight forward", their
  // ask), how far round it hits (a wiki's hitboxes are generous), how long before it's gone
  rpg: {
    id: 'rpg', name: 'RPG', slot: 0, cls: 'launcher', model: 'rpg', auto: false,
    cooldown: 0.25, damage: 100, head: 1, mag: 1, reserve: 17, reload: 1.04, equip: 1.0,
    spread: 0, adsSpread: 0, range: 300, recoil: 0.06, adsFov: 0.85, speedMul: 0.85, sound: 'rpg',
    proj: { kind: 'rocket', speed: 50, gravity: 0, radius: 0.25, life: 5 },
    // it goes off like a grenade (their asks, 2026-12-14): 100 to whoever it hits, the head no more, and 50 to
    // every other enemy in the blast ("RPG explosion damage is 50 and bodyshot is 100": Rivals' numbers);
    // anyone in it is thrown: rocket jumps
    blast: { radius: 8, damage: 50 },      // (16 studs, the Grenade's)
    blurb: 'A rocket: 100 on a hit, 50 to everyone else in its blast. Rocket jump with it.'
  },
  bow: {
    id: 'bow', name: 'Bow', slot: 0, cls: 'bow', model: 'bow', auto: true,
    cooldown: 0.6, damage: 30, head: 2, mag: 1, reserve: 30, reload: 0.45, equip: 0.5,
    spread: 0, adsSpread: 0, range: 300, recoil: 0.02, speedMul: 1.05, airJump: true, sound: 'bow', noFlash: true,
    // the right button draws it instead of aiming (player.js): 100% -> 125% -> 150% -> 200% over the time
    charge: { time: 2.3, steps: [1, 1.25, 1.5, 2] },
    // (its hitbox: 3 studs, the Fandom wiki's since Update 17, so 0.75 units round it). The arrow drops in an
    // arc, and the charge makes it faster, so it goes further (their ask, 2026-12-14: "the arrow should have
    // Parabola and charge will be shoot farther"; Rivals' arrows drop too): `speed` at 100%, `charged` at
    // 200%, the steps between in proportion (Agent.launch)
    proj: { kind: 'arrow', speed: 60, charged: 120, gravity: 18, radius: 0.75, life: 4 },
    blurb: 'Hold right-click to charge it, up to double, and let go to shoot. Hold left-click to loose fast. Double jump.'
  },
  dagger: {
    id: 'dagger', name: 'Daggers', slot: 1, cls: 'daggers', model: 'dagger', auto: true,
    cooldown: 0.6, damage: 20, head: 2, mag: 2, reserve: 60, reload: 0.36, equip: 0.4,
    spread: 0.4, adsSpread: 0.4, range: 200, recoil: 0.012, speedMul: 1.1, airJump: true, sound: 'dagger', noFlash: true, noAds: true,
    burst: { n: 2, gap: 0.1 },             // one click throws the pair, right hand then left
    proj: { kind: 'dagger', speed: 65, gravity: 14, radius: 0.25, life: 3 },
    blurb: 'Throws both: 20 each, 40 to the head. Fast reload. Double jump.'
  },
  g17: {
    id: 'g17', name: 'Handgun', slot: 1, cls: 'pistol', model: 'g17', auto: false,
    cooldown: 0.13, damage: 12, head: 1.25, falloff: [20, 70, 0.25], mag: 13, reserve: 91, reload: 1.06, equip: 0.2,
    spread: 0.5, adsSpread: 0.1, range: 140, recoil: 0.02, adsFov: 0.85, speedMul: 1.0, sound: 'g17',
    blurb: 'Quick, accurate sidearm.'
  },
  mp: {
    id: 'mp', name: 'Uzi', slot: 1, cls: 'pistol', model: 'mp', auto: true,
    cooldown: 0.07, damage: 8, head: 1.25, falloff: [12, 45, 0.5], mag: 30, reserve: 120, reload: 1.5, equip: 0.32,
    spread: 1.0, adsSpread: 0.6, range: 100, recoil: 0.009, adsFov: 0.88, speedMul: 1.0, sound: 'mp',
    adsCross: true,     // aims over the top of its sights (its rear sight is a small ring), so the crosshair stays
    blurb: 'Sprays fast, empties faster.'
  },
  revolver: {
    id: 'revolver', name: 'Revolver', slot: 1, cls: 'pistol', model: 'revolver', auto: false,
    cooldown: 0.4, damage: 30, head: 4 / 3, falloff: [37.5, 75, 0.5], mag: 6, reserve: 36, reload: 1.8, equip: 0.6,
    spread: 0.5, adsSpread: 0.05, range: 160, recoil: 0.045, adsFov: 0.82, speedMul: 1.0, sound: 'revolver',
    blurb: 'Six heavy rounds. 40 to the head.'
  },
  fists: {
    id: 'fists', name: 'Fists', slot: 2, cls: 'fists', model: null, melee: true, auto: true, equip: 0.55,
    cooldown: 0.35, damage: 30, head: 1, range: 3.0, speedMul: 1.05, airJump: true, sound: 'fist',
    blurb: 'Fast jabs. Grants a mid-air double jump.'
  },
  knife: {
    id: 'knife', name: 'Knife', slot: 2, cls: 'knife', model: 'knife', melee: true, auto: false, equip: 0.45,
    cooldown: 0.6, damage: 40, head: 1, range: 3.0, speedMul: 1.1, sound: 'knife',
    // the stab (right-click / F): 40 damage, or 150 (a kill) from behind. backstabDot: how far
    // round their back counts (-0.15 = anywhere behind their shoulders)
    backstab: 150, backstabDot: -0.15, stabCooldown: 1.25, stabRange: 3.5,
    blurb: 'Right-click or F stabs: a kill from behind.'
  },
  grenade: {
    id: 'grenade', name: 'Grenade', slot: 3, cls: 'grenade', model: 'grenade', throwable: true, equip: 0.5,
    recharge: 30, fuse: 2.0, radius: 8, damage: 75, throwSpeed: 21, speedMul: 1.0, sound: 'throw',
    blurb: 'Pull, cook, throw. Recharges every 30 s.'
  },
  flash: {
    id: 'flash', name: 'Flashbang', slot: 3, cls: 'grenade', model: 'flash', throwable: true, equip: 0.3,
    perRound: 2, fuse: 1.6, radius: 30, damage: 0, flash: 3.0, throwSpeed: 22, speedMul: 1.0, sound: 'throw',
    blurb: 'Blinds anyone looking at it. Two per round.'
  }
};

const WEAPONS_BY_SLOT = [0, 1, 2, 3].map(s => Object.values(WEAPON_DEFS).filter(w => w.slot === s));
const FLASH_FADE = 1.2;          // after a flashbang's blind, the white clears over this long (s)
const DEFAULT_LOADOUT = ['ak', 'g17', 'fists', 'grenade'];
/** Most Played Weapons (their call, 2026-12-17: "most Primary, most Secondary, most Melee, most Utility, not first second third
    fourth", and most played = the longest play time): one of each kind, in that order, the one held longest in matches
    (wstats t: seconds held); a kind never played yet: the loadout's (the default's) */
function mostPlayed(wstats, loadout) {
  const out = [];
  for (let s = 0; s < 4; s++) {
    let best = null, bt = 0;
    for (const id in wstats || {}) {
      const d = WEAPON_DEFS[id], w = wstats[id];
      if (d && d.slot === s && w && w.t > bt) { bt = w.t; best = id; }
    }
    if (!best) best = [loadout && loadout[s], DEFAULT_LOADOUT[s]].find(id => WEAPON_DEFS[id] && WEAPON_DEFS[id].slot === s);
    out.push(best);
  }
  return out;
}

/** clip names per weapon (Blender actions) */
const PISTOL_CLIPS = { idle: 'pistol_idle', equip: 'pistol_equip', fire: 'pistol_fire', reload: 'pistol_reload', inspect: 'pistol_inspect', tp: 'tp_pistol', tpReload: 'tp_reload_pistol' };
const GRENADE_CLIPS = { idle: 'grenade_idle', equip: 'grenade_equip', pull: 'grenade_pull', cocked: 'grenade_cocked', release: 'grenade_release',
  inspect: 'grenade_inspect', tp: 'tp_grenade', tpPull: 'tp_grenade_pull', tpCocked: 'tp_grenade_cocked', tpRelease: 'tp_throw_release' };
const WEAPON_CLIPS = {
  ak: { idle: 'ak_idle', equip: 'ak_equip', fire: 'ak_fire', reload: 'ak_reload', inspect: 'ak_inspect', tp: 'tp_ak', tpReload: 'tp_reload_ak' },
  shotgun: { idle: 'shotgun_idle', equip: 'shotgun_equip', fire: 'shotgun_fire', adsFire: 'shotgun_ads_fire', pumpFire: true, reloadStart: 'shotgun_reload_start',
    reloadShell: 'shotgun_insert', reloadEnd: 'shotgun_reload_end', inspect: 'shotgun_inspect', tp: 'tp_shotgun', tpShell: 'tp_shell', tpPump: 'tp_pump' },
  sniper: { idle: 'sniper_idle', equip: 'sniper_equip', fire: 'sniper_fire', pumpFire: true, reload: 'sniper_reload', inspect: 'sniper_inspect',
    tp: 'tp_sniper', tpReload: 'tp_reload_sniper' },
  // the Handgun's own reload racks the slide (its Handgun Slide Pull and Slide Release sounds); the Uzi keeps the plain one
  g17: Object.assign({}, PISTOL_CLIPS, { reload: 'g17_reload' }), mp: PISTOL_CLIPS,
  revolver: { idle: 'revolver_idle', equip: 'revolver_equip', fire: 'revolver_fire', reload: 'revolver_reload',
    inspect: 'revolver_inspect', tp: 'tp_pistol', tpReload: 'tp_reload_pistol' },
  fists: { idle: 'fists_idle', equip: 'fists_equip', attack: ['fists_punch_r', 'fists_punch_l'], tp: 'tp_fists', tpAttack: ['tp_punch_r', 'tp_punch_l'] },
  knife: { idle: 'knife_idle', equip: 'knife_equip', attack: ['knife_slash1', 'knife_slash2'], heavy: 'knife_stab', inspect: 'knife_inspect',
    tp: 'tp_knife', tpAttack: ['tp_slash', 'tp_slash'], tpHeavy: 'tp_stab' },
  grenade: GRENADE_CLIPS, flash: GRENADE_CLIPS,
  // draw: the Bow drawn while the right button's held (its last frame stays), loose: shot from the draw;
  // tpFire: the body's shot (the guns' is a kick: character.js)
  rpg: { idle: 'rpg_idle', equip: 'rpg_equip', fire: 'rpg_fire', reload: 'rpg_reload', inspect: 'rpg_inspect', tp: 'tp_rpg', tpReload: 'tp_reload_rpg' },
  bow: { idle: 'bow_idle', equip: 'bow_equip', fire: 'bow_fire', draw: 'bow_draw', loose: 'bow_release', reload: 'bow_reload', inspect: 'bow_inspect',
    tp: 'tp_bow', tpDraw: 'tp_bow_draw', tpFire: 'tp_bow_release', tpReload: 'tp_reload_bow' },
  dagger: { idle: 'dagger_idle', equip: 'dagger_equip', fire: 'dagger_fire', reload: 'dagger_reload', inspect: 'dagger_inspect',
    tp: 'tp_dagger', tpFire: 'tp_dagger_throw', tpReload: 'tp_reload_dagger' }
};

/** fraction of a mag reload at which the new magazine is in (from the clip's "magin" marker) */
function magInFraction(id) {
  const c = AnimLib.get(WEAPON_CLIPS[id].reload);
  if (!c) return 0.6;
  const ev = c.events.find(e => e.name === 'magin');
  return ev ? ev.t / c.dur : 0.6;
}

/** which rig joint each weapon part rides on ("spare" = the copy held in the left hand:
    a fresh magazine, a shotgun shell, or the pulled grenade pin; "left": the Daggers' second one.
    A part not listed rides with the body: the Bow's string) */
const PART_JOINTS = {
  vm: { body: 'VM_Gun', mag: 'VM_Mag', slide: 'VM_Slide', pump: 'VM_Slide', bolt: 'VM_Slide', pin: 'VM_Pin', spoon: 'VM_Gun', spare: 'VM_L_Item', left: 'VM_L_Item' },
  r15: { body: 'RightGrip', mag: 'GunMag', slide: 'GunSlide', pump: 'GunSlide', bolt: 'GunSlide', pin: 'GunPin', spoon: 'RightGrip', spare: 'LeftItem', left: 'LeftItem' }
};

/** Attach a weapon's parts to a rig. Returns {parts, objects} so it can be removed. */
function attachWeapon(rig, weaponId) {
  const def = WEAPON_DEFS[weaponId];
  const out = { id: weaponId, objects: [], parts: {}, rig };
  if (!def || !def.model) return out;
  const parts = Assets.weaponParts(def.model);
  if (!parts) return out;
  const map = PART_JOINTS[rig.type];
  const tp = rig.type === 'r15';
  const attach = Assets.data.tpAttach;
  const add = (obj, joint) => {
    if (tp) {
      obj.quaternion.fromArray(attach.quat);
      obj.scale.setScalar(attach.scale);
    }
    rig.joints[joint].add(obj);
    out.objects.push(obj);
  };
  for (const k in parts) {
    if (k === 'shell' || k === 'proj') continue;          // only ever seen in the left hand / flying (projectiles.js)
    add(parts[k], map[k] || map.body);
    out.parts[k] = parts[k];
  }
  const spareSrc = def.charge ? null : parts.mag || parts.pin || parts.shell;      // (the Bow's left hand holds the bow)
  if (spareSrc) {
    const spare = spareSrc === parts.shell ? spareSrc : spareSrc.clone(true);
    add(spare, map.spare);
    out.parts.spare = spare;
  }
  return out;
}

const RL_CLIP_IN = 0.07;      // (s) a reload clip's fade in (0.1-0.12) is past half by then: its own show/hide rules
/** what's still in hand: the RPG's rocket, the Bow's arrow and the Daggers (the right one, then the left)
    go when they're fired and come back with the reload, whose clip shows them as they come in */
function ammoLook(att, def, ammo, rl) {
  if (!att || !def || !def.proj || att.id !== def.id || att.stowed) return;
  const P = att.parts;
  // reloading, the clip shows what goes in when it puts it in (it hides it till then), but only once it has
  // faded in: its first moments would show an empty RPG's rocket for a few frames
  const reloading = !!rl && !(rl.t < RL_CLIP_IN);
  if (def.burst) {
    if (P.body) P.body.visible = reloading || ammo >= 2;
    if (P.left) P.left.visible = reloading || ammo >= 1;
  } else if (P.mag) P.mag.visible = reloading || ammo > 0;
}

/** where what it fires leaves from, in the world: the front of the rocket in the tube, the arrow's point,
    a dagger's point (left: the Daggers' left one). Its part's front, the middle of its tip (cached) */
const _lpv = new THREE.Vector3();
/** the Daggers on show (their pictures, the armory): the pair crossed in an X at their middles (their ask,
    2026-12-14: "the dagger should be like double"). parts: Assets.weaponParts', as they came */
function crossPair(def, parts) {
  if (def.cls !== 'daggers' || !parts || !parts.body || !parts.left) return;
  // (crossed on the blades, a third of the way down from the points, so the guards stand apart; each turned
  // 40 degrees across its flat, a little apart so they don't cut through each other)
  const bb = new THREE.Box3().setFromObject(parts.body), zm = bb.min.z + (bb.max.z - bb.min.z) * 0.36;
  for (const [m, a, dx] of [[parts.body, 0.7, 0.025], [parts.left, -0.7, -0.025]]) {
    m.rotation.set(a, 0, 0);
    m.position.set(dx, zm * Math.sin(a), zm - zm * Math.cos(a));
  }
}
function launchPoint(att, def, left, out) {
  const P = att && att.parts, host = P && (def.burst ? (left ? P.left : P.body) : P.mag || P.body);
  if (!host || !host.geometry) return null;
  const g = host.geometry;
  if (!g.userData.front) {
    g.computeBoundingBox();
    const b = g.boundingBox, a = g.attributes.position, tip = [];
    for (let i = 0; i < a.count; i++) if (a.getZ(i) < b.min.z + 0.01) tip.push(_lpv.fromBufferAttribute(a, i).clone());
    const c = new THREE.Vector3();
    for (const t of tip) c.add(t);
    g.userData.front = tip.length ? c.divideScalar(tip.length).setZ(b.min.z) : new THREE.Vector3(0, 0, b.min.z);
  }
  host.updateWorldMatrix(true, false);
  return out.copy(g.userData.front).applyMatrix4(host.matrixWorld);
}

function detachWeapon(att) {
  if (!att) return;
  if (att.id === 'fists' && att.rig) Wraps.hands(att.rig, null);      // (the Fists' wrap comes off the arms)
  if (att.charm) Charms.put(att, null);                                // (its charm: the Fists' hangs off the arm itself)
  if (att.bow) Bow.release(att);                                       // (the Bow's own bending copy: bow.js)
  for (const o of att.objects) if (o.parent) o.parent.remove(o);
  att.objects.length = 0;
}
