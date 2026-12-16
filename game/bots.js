/* =====================================================================
   bots.js — match bots, lobby wanderers and practice dummies.
   ===================================================================== */
'use strict';

const BOT_NAMES = ['NovaPlays', 'Blockstar', 'PixelRush', 'ToastyTom', 'Zenith_77', 'LuckyLlama', 'Crunchy',
  'MangoMaze', 'ByteKnight', 'SkyHopper', 'Frostbyte', 'QuietStorm', 'Dashy', 'Mellow_V', 'RocketRae', 'Nuggetz',
  'OrbitOwl', 'SnappyJo', 'Glitchy', 'TurboTaco', 'Kiwi_Kid', 'Lumen', 'Brickley', 'Vex', 'Mochi', 'Juno_x'];
const SKINS = ['#f5cd30', '#f2c5a0', '#cc8e69', '#8c583a', '#ead2b2', '#ffcc99'];
const PANTS = ['#2b3445', '#1f2937', '#3b2f2a', '#334155', '#4b5563'];
const NPC_SHIRTS = ['#e84d4d', '#4d7be8', '#44c26b', '#f2b134', '#9b59b6', '#f4f5f7', '#1f2937', '#ec6fb4'];
const _b1 = new THREE.Vector3(), _b2 = new THREE.Vector3(), _b3 = new THREE.Vector3();
const _bp = new THREE.Vector3(), _bv = new THREE.Vector3();
const _bs = { pos: new THREE.Vector3(), vel: new THREE.Vector3() };

const Bots = {
  used: new Set(),
  name() {
    const free = BOT_NAMES.filter(n => !this.used.has(n));
    const n = free.length ? pick(free) : 'Bot' + randInt(100, 999);
    this.used.add(n);
    return n;
  },
  release(name) { this.used.delete(name); },
  randomLoadout() {
    return [pick(WEAPONS_BY_SLOT[0]).id, pick(WEAPONS_BY_SLOT[1]).id, pick(WEAPONS_BY_SLOT[2]).id, pick(WEAPONS_BY_SLOT[3]).id];
  },
  make(team, kind, opts) {
    const o = opts || {};
    const name = o.name || this.name();
    const shirt = o.shirt || (TEAMS[team] ? TEAMS[team].shirt : '#888');
    // (a bot looks like a player: a level, maybe a win streak, wraps, a name colour, a ping)
    const prof = kind === 'dummy' ? null : Progress.botProfile(name);
    const a = new Agent({ name, team, kind: kind || 'bot', loadout: o.loadout || this.randomLoadout(),
      colors: { skin: o.skin || pick(SKINS), shirt, pants: o.pants || pick(PANTS) }, invulnerable: o.invulnerable, unarmed: o.unarmed, wraps: prof && prof.wraps, charms: prof && prof.charms, fins: prof && prof.fins });
    if (prof) { a.level = prof.level; a.streak = prof.streak; a.paint = prof.paint; a.ping = prof.ping; a.dev = prof.dev; }
    a.ai = { skill: o.skill !== undefined ? o.skill : rand(0.15, 0.5), losT: 0, wp: null, wpT: 0, strafe: 1, strafeT: 0,
      jumpCd: 0, react: 0, nadeT: rand(5, 10), stuckT: 0, lastPos: new THREE.Vector3(), chatT: rand(8, 30), nadeHold: 0, wantNade: false,
      burstT: 0, pauseT: 0 };
    a.ai.spreadMul = lerp(3.4, 2.2, a.ai.skill);
    return a;
  },

  /** pick the throw pitch whose arc lands closest to the target (same physics as the real grenade) */
  nadePitch(b, t) {
    const saved = b.pitch;
    let best = 0.3, bestErr = 1e9;
    const fuse = Math.min(b.cooking ? b.cookT : b.weapon.fuse, 2.5);
    for (let k = -2; k <= 11; k++) {
      b.pitch = k * 0.09;
      b.throwParams(_bp, _bv);
      _bs.pos.copy(_bp); _bs.vel.copy(_bv);
      for (let tt = 0; tt < fuse; tt += NADE_DT) if (nadeStep(_bs)) break;
      const err = _bs.pos.distanceTo(t.pos);
      if (err < bestErr) { bestErr = err; best = b.pitch; }
    }
    b.pitch = saved;
    return best;
  },

  /** from behind a spawn screen (maps.js Spawn cover: between its ends, farther out than its line) to
      somewhere past it: round its nearer end first. Otherwise straight there (null) */
  viaFor(b, wp) {
    const ex = Match.map && Match.map.exits;
    let best = null, bd = Infinity;
    if (ex) for (const [x, z, ax] of ex) {
      // (a screen across z: the usual two; ax 'x': one across x, a third side's: Foundry's west one)
      const [bu, bv, wu, eu, ev] = ax === 'x' ? [b.pos.x, b.pos.z, wp.x, x, z] : [b.pos.z, b.pos.x, wp.z, z, x];
      const behind = Math.sign(bu) === Math.sign(eu) && Math.abs(bu) > Math.abs(eu) && Math.abs(bv) < Math.abs(ev);
      const past = Math.sign(wu) !== Math.sign(eu) || Math.abs(wu) < Math.abs(eu);
      if (!behind || !past) continue;
      const d = Math.hypot(x - b.pos.x, z - b.pos.z) + Math.hypot(wp.x - x, wp.z - z);
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best;
  },

  // ------------------------------------------------------------ match AI
  updateMatchBot(b, dt, frozen) {
    const ai = b.ai;
    if (!b.alive) return;
    if (frozen) { b.wish.set(0, 0, 0); b.update(dt, true); return; }
    ai.losT -= dt; ai.jumpCd -= dt; ai.strafeT -= dt; ai.nadeT -= dt; ai.wpT -= dt;
    const eye = _b1.set(b.pos.x, b.pos.y + b.height * 0.85, b.pos.z);
    if (ai.losT <= 0) {
      ai.losT = rand(0.12, 0.2);
      let best = null, bestD = 1e9, nearest = null, nearD = 1e9;
      for (const o of G.agents) {
        if (!o.alive || o === b || !Combat.canHurt(b, o)) continue;
        const tp = _b2.set(o.pos.x, o.pos.y + o.height * 0.7, o.pos.z);
        const d = tp.distanceTo(eye);
        if (d < nearD) { nearD = d; nearest = o; }
        if (d > 90) continue;
        const dir = tp.sub(eye).normalize();
        if (World.raycast(eye, dir, d) >= d - 0.5 && d < bestD) { bestD = d; best = o; }
      }
      if (best !== ai.target) ai.react = lerp(0.95, 0.5, ai.skill) + rand(0, 0.3);
      ai.target = best; ai.targetD = bestD; ai.nearest = nearest;
      if (best) ai.lastSeen = best.pos.clone();
    }
    const t = ai.target && ai.target.alive ? ai.target : null;
    const move = _b3.set(0, 0, 0);
    b.ads = 0;                     // (scoped in again below while it has a target for a scoped gun)
    if (ai.strafeT <= 0) { ai.strafe = Math.random() < 0.5 ? 1 : -1; ai.strafeT = rand(0.6, 1.6); }
    if (t && b.flashT <= 0) {
      const d = ai.targetD;
      const lo = b.loadout.map(id => WEAPON_DEFS[id]);
      let want = 0;
      if (d < 3.2) want = 2;
      else if (lo[0].id === 'shotgun' && d > 22) want = 1;
      else if (lo[0].id === 'sniper' && d < 8) want = 1;
      if (ai.nadeT <= 0 && d > 9 && d < 30 && b.utilReady(lo[3].id) && !b.nadeState) { want = 3; ai.nadeT = rand(8, 16); ai.wantNade = true; }
      if (b.nadeState || (b.slot === 3 && ai.wantNade)) want = 3;
      if (want !== b.slot && b.equipT <= 0 && !b.nadeState && (b.reloadT <= 0 || d < 6)) b.equip(want);
      // aim
      const aimY = t.pos.y + t.height * (Math.random() < ai.skill * 0.12 ? 0.86 : 0.55);
      // (no leading: bots aim where you were. A shot that drops, an arrow's or a dagger's, they aim that much
      // higher, as a player learns to)
      const P = b.weapon && b.weapon.proj, far = Math.hypot(t.pos.x - eye.x, t.pos.z - eye.z);
      const drop = P && P.gravity ? 0.5 * P.gravity * (far / P.speed) * (far / P.speed) : 0;
      const aimV = _b2.set(t.pos.x - eye.x, aimY + drop - eye.y, t.pos.z - eye.z);
      const yawT = Math.atan2(-aimV.x, -aimV.z);
      const pitchT = Math.atan2(aimV.y, Math.hypot(aimV.x, aimV.z));
      const turn = lerp(2.6, 5.5, ai.skill) * dt;
      b.yaw = lerpAngle(b.yaw, yawT + Math.sin(G.t * 1.7 + b.id) * 0.06 * (1 - ai.skill), Math.min(1, turn));
      b.pitch = lerp(b.pitch, pitchT, Math.min(1, turn));
      b.bodyYaw = lerpAngle(b.bodyYaw, b.yaw, Math.min(1, dt * 12));
      ai.react -= dt;
      const def = b.weapon;
      if (def.throwable) {
        if (!b.nadeState && b.equipT <= 0 && ai.wantNade && Math.abs(angleDiff(b.yaw, yawT)) < 0.3) {
          if (b.beginThrow(false)) { ai.nadeHold = rand(0.35, 1.0); ai.nadePitch = this.nadePitch(b, t); }
          ai.wantNade = false;
        }
        if (b.nadeState === 'pull' || b.nadeState === 'cocked') {
          const before = ai.nadeHold;
          ai.nadeHold -= dt;
          if (before > 0 && ai.nadeHold <= 0) ai.nadePitch = this.nadePitch(b, t);
          b.pitch = ai.nadePitch;
          b.nadeHeld = ai.nadeHold > 0;
        }
      } else {
        // a scoped gun stays scoped in while there's a target in range, as a player would (and
        // its scope glints: FX.updateGlints)
        b.ads = def.scope && b.equipT <= 0 && b.reloadT <= 0 && d < def.range * 0.7 ? 1 : 0;
        // fire in short bursts with breaks, only roughly on target
        if (ai.pauseT > 0) ai.pauseT -= dt;
        const aligned = Math.abs(angleDiff(b.yaw, yawT)) < 0.1 && Math.abs(b.pitch - pitchT) < 0.1;
        if (aligned && ai.react <= 0 && ai.pauseT <= 0) {
          const inRange = def.melee ? d < def.range + 0.8 : d < def.range * 0.7;
          if (inRange) {
            if (b.tryFire(eye, lookDir(b.yaw, b.pitch, _b2), false) && def.auto) {
              ai.burstT += def.cooldown;
              if (ai.burstT > rand(0.35, 0.7)) { ai.burstT = 0; ai.pauseT = rand(0.35, 0.8); }
            }
            if (!def.auto) ai.react = rand(0.25, 0.6) * (1.3 - ai.skill);
          }
        }
      }
      // movement
      const fwd = _b2.set(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z);
      const dxz = Math.max(0.01, fwd.length());
      fwd.divideScalar(dxz);
      const right = _b1.set(-fwd.z, 0, fwd.x);
      // (a rocket's blast throws the bot too, so not too near; the Daggers drop, so nearer)
      const pref = def.melee ? 0 : (def.id === 'sniper' ? 24 : def.id === 'shotgun' ? 6 : def.blast ? 16 : def.burst ? 10 : 14);
      if (def.melee || dxz > pref + 6) move.addScaledVector(fwd, 1).addScaledVector(right, ai.strafe * 0.35);
      else if (dxz < pref - 5) move.addScaledVector(fwd, -0.6).addScaledVector(right, ai.strafe * 0.8);
      else move.addScaledVector(right, ai.strafe);
      if (def.melee && dxz < 9 && b.grounded && Math.random() < dt * 0.8) b.trySlide();
      if (b.canAirJump() && b.vel.y < 1 && Math.random() < dt * 3) b.jump(true);
    } else {
      // roam: chase the last seen spot, then waypoints
      if (!ai.wp || ai.wpT <= 0 || Math.hypot(ai.wp.x - b.pos.x, ai.wp.z - b.pos.z) < 2.2) {
        const wps = Match.map.waypoints;
        if (ai.lastSeen && Math.random() < 0.6) ai.wp = { x: ai.lastSeen.x + rand(-4, 4), z: ai.lastSeen.z + rand(-4, 4) };
        else if (ai.nearest && Math.random() < 0.5) ai.wp = { x: ai.nearest.pos.x + rand(-6, 6), z: ai.nearest.pos.z + rand(-6, 6) };
        else { const w = pick(wps); ai.wp = { x: w[0], z: w[1] }; }
        ai.wpT = rand(2.5, 5);
        ai.lastSeen = null;
        ai.via = this.viaFor(b, ai.wp);
      }
      if (ai.via && Math.hypot(ai.via.x - b.pos.x, ai.via.z - b.pos.z) < 1.5) ai.via = null;
      const to = ai.via || ai.wp;
      move.set(to.x - b.pos.x, 0, to.z - b.pos.z);
      if (move.lengthSq() > 0.05) {
        const my = Math.atan2(-move.x, -move.z);
        b.yaw = lerpAngle(b.yaw, my, Math.min(1, dt * 7));
        b.bodyYaw = lerpAngle(b.bodyYaw, b.yaw, Math.min(1, dt * 10));
        b.pitch = lerp(b.pitch, 0, dt * 4);
      }
      if (b.nadeState === 'pull' || b.nadeState === 'cocked') b.nadeHeld = false;   // lost sight: just throw it
      else if (b.slot !== 0 && b.equipT <= 0 && !b.nadeState) b.equip(0);
    }
    if (b.flashT > 0) { move.set(Math.sin(G.t * 2 + b.id), 0, Math.cos(G.t * 1.3)).multiplyScalar(0.4); if (b.nadeState) b.nadeHeld = false; }
    if (move.lengthSq() > 0.01) move.normalize();
    if (b.grounded && ai.jumpCd <= 0 && move.lengthSq() > 0.1) {
      const probe = _b1.set(b.pos.x, b.pos.y + 0.7, b.pos.z);
      if (World.raycast(probe, move, 1.6) < 1.3) { b.jump(true); ai.jumpCd = 0.9; ai.strafe = -ai.strafe; }
      else if (Math.random() < dt * 0.25 * ai.skill) { b.jump(true); ai.jumpCd = 1.5; }
    }
    ai.stuckT += dt;
    if (ai.stuckT > 1.2) {
      if (ai.lastPos.distanceTo(b.pos) < 0.8 && move.lengthSq() > 0.1) { ai.wp = null; ai.strafe = -ai.strafe; if (b.grounded) b.jump(true); }
      ai.lastPos.copy(b.pos); ai.stuckT = 0;
    }
    b.wantCrouch = false;
    if (b.crouching && !b.sliding) b.setCrouch(false);
    b.wish.copy(move);
    b.update(dt, false);
    if (!t && b.weapon.mag && b.ammo[b.weapon.id] < b.weapon.mag * 0.5 && b.reloadT <= 0) b.reload();
  },

  // ------------------------------------------------------------ lobby wanderers
  updateNPC(b, dt) {
    const ai = b.ai;
    ai.wpT -= dt; ai.chatT -= dt;
    const door = MAPS.lobby.door;
    if (!ai.wp || ai.wpT <= 0) {
      if (ai.pause > 0) { ai.pause -= dt; b.wish.set(0, 0, 0); }
      else {
        const w = pick(MAPS.lobby.wander);
        ai.wp = { x: w[0] + rand(-2, 2), z: w[1] + rand(-2, 2) };
        ai.wpT = rand(9, 14);
        ai.pause = 0;
        // the queue hall and the main hall meet at one doorway: go through it
        ai.via = door && (b.pos.z < door.z) !== (ai.wp.z < door.z) ? { x: rand(-door.half, door.half), z: door.z } : null;
      }
    }
    if (ai.wp) {
      if (ai.via && Math.hypot(ai.via.x - b.pos.x, ai.via.z - b.pos.z) < 1.5) ai.via = null;
      const to = ai.via || ai.wp;
      const mv = _b3.set(to.x - b.pos.x, 0, to.z - b.pos.z);
      const d = mv.length();
      if (d < 1.2 && !ai.via) {
        ai.wp = null; ai.pause = rand(1.5, 5); ai.wpT = ai.pause;
        b.wish.set(0, 0, 0);
        if (Math.random() < 0.18) { b.emote = 'dance'; ai.danceT = rand(3, 6); }
      } else {
        mv.divideScalar(Math.max(d, 0.01));
        b.wish.copy(mv).multiplyScalar(0.9);
        b.bodyYaw = lerpAngle(b.bodyYaw, Math.atan2(-mv.x, -mv.z), Math.min(1, dt * 8));
        b.yaw = b.bodyYaw;
        if (b.grounded && World.raycast(_b1.set(b.pos.x, b.pos.y + 0.6, b.pos.z), mv, 1.4) < 1.2) b.jump(true);
      }
    }
    if (b.emote) { ai.danceT -= dt; if (ai.danceT <= 0) b.emote = null; }
    if (ai.chatT <= 0) { ai.chatT = rand(14, 40); Chat.botLine(b, 'lobby'); }
    b.update(dt, false);
  },

  // ------------------------------------------------------------ practice dummies
  updateDummy(b, dt) {
    if (!b.alive) {
      b.deadT += dt;
      if (b.deadT > 2.0) { b.spawn(b.home); b.hp = b.maxHp; }
      return;
    }
    if (b.hp < b.maxHp) { b.regenT = (b.regenT || 0) + dt; if (b.regenT > 3) b.hp = Math.min(b.maxHp, b.hp + dt * 80); }
    else b.regenT = 0;
    if (b.mover) {
      const m = b.mover;
      const target = m.x0 + Math.sin(G.t * m.speed + m.phase) * m.range;
      b.wish.set(clamp((target - b.pos.x) * 0.8, -1, 1), 0, 0);
      b.update(dt, false);
      b.bodyYaw = b.home.yaw;
    } else {
      b.wish.set(0, 0, 0);
      b.update(dt, true);
    }
  }
};
