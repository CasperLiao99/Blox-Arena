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
  grenade: GRENADE_CLIPS, flash: GRENADE_CLIPS
};

/** fraction of a mag reload at which the new magazine is in (from the clip's "magin" marker) */
function magInFraction(id) {
  const c = AnimLib.get(WEAPON_CLIPS[id].reload);
  if (!c) return 0.6;
  const ev = c.events.find(e => e.name === 'magin');
  return ev ? ev.t / c.dur : 0.6;
}

/** which rig joint each weapon part rides on ("spare" = the copy held in the left hand:
    a fresh magazine, a shotgun shell, or the pulled grenade pin) */
const PART_JOINTS = {
  vm: { body: 'VM_Gun', mag: 'VM_Mag', slide: 'VM_Slide', pump: 'VM_Slide', bolt: 'VM_Slide', pin: 'VM_Pin', spoon: 'VM_Gun', spare: 'VM_L_Item' },
  r15: { body: 'RightGrip', mag: 'GunMag', slide: 'GunSlide', pump: 'GunSlide', bolt: 'GunSlide', pin: 'GunPin', spoon: 'RightGrip', spare: 'LeftItem' }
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
    if (k === 'shell') continue;          // only ever seen in the left hand
    add(parts[k], map[k] || map.body);
    out.parts[k] = parts[k];
  }
  const spareSrc = parts.mag || parts.pin || parts.shell;
  if (spareSrc) {
    const spare = spareSrc === parts.shell ? spareSrc : spareSrc.clone(true);
    add(spare, map.spare);
    out.parts.spare = spare;
  }
  return out;
}

function detachWeapon(att) {
  if (!att) return;
  if (att.id === 'fists' && att.rig) Wraps.hands(att.rig, null);      // (the Fists' wrap comes off the arms)
  if (att.charm) Charms.put(att, null);                                // (its charm: the Fists' hangs off the arm itself)
  for (const o of att.objects) if (o.parent) o.parent.remove(o);
  att.objects.length = 0;
}
