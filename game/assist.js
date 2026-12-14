/* =====================================================================
   assist.js — aim assist and auto shoot, for the touch buttons and a controller only (their ask,
   2026-12-10: "as Rivals'"). What Rivals' own update notes say theirs does, and so ours:
   · Aim Assist: only enemies inside a 15° cone round the crosshair (Rivals cut theirs from 180° to
     15°), with a springy pull; nothing while you're blinded; Settings' Aim Assist strength (0-100%).
     Ours: the view is drawn toward the nearest enemy in the cone (to the nearest point on their body,
     so it doesn't drag your aim off their head to their chest), harder while you aim down sights, gently
     while you're touching nothing; and turning slows a little while you're on them
   · Auto Shoot (Rivals' Handicaps): it fires for you while an enemy is under your crosshair, after a
     reaction time: Enabled, yours (25 ms at the least, as Rivals'); Dynamic, by the weapon: longer for
     the hard-hitting slow ones (Sniper, Revolver, Shotgun). Not while blinded, not an enemy out of a
     melee weapon's reach, not a Sniper that isn't scoped, not grenades. It doesn't aim
   The numbers (pull, slow down, Dynamic's times) are ours: Rivals doesn't publish theirs
   ===================================================================== */
'use strict';

const ASSIST_CONE = 7.5 * Math.PI / 180;      // half of the 15° cone
const ASSIST_DYN = { sniper: 450, revolver: 320, rpg: 320 };   // Dynamic's slow ones (ms)
const _asO = new THREE.Vector3(), _asD = new THREE.Vector3(), _asP = new THREE.Vector3(), _asT = new THREE.Vector3();

const Assist = {
  tgt: null, vy: 0, vp: 0, fr: 1, onT: 0, firing: false,

  /** the touch buttons or a controller: these are theirs (mouse and keyboard: never) */
  on() { return Input.scheme === 'touch' || Input.scheme === 'pad' || !!AdminTools.get('assist'); },     // (Handicaps: admin.js)
  blind() { return UI.flashT > FLASH_FADE * 0.4; },
  /** the point on an enemy's body nearest the line you're looking along (their middle line, feet to
      head), and how far off it the line is, as an angle less their body's width; null: not in sight */
  near(p, a, eye, dir, out) {
    const ex = a.pos.x - eye.x, ez = a.pos.z - eye.z, dh = Math.hypot(ex, ez), hl = Math.hypot(dir.x, dir.z);
    if (dh < 0.3) return null;
    const along = (ex * dir.x + ez * dir.z) / Math.max(1e-6, hl * hl);           // (how far along the line their middle is)
    if (along <= 0) return null;                                                // (behind you)
    const y = clamp(eye.y + dir.y * along, a.pos.y + 0.45, a.pos.y + a.height - 0.3);
    out.set(a.pos.x, y, a.pos.z);
    const to = _asT.copy(out).sub(eye), dist = to.length();
    to.divideScalar(dist);
    const off = Math.acos(clamp(to.dot(dir), -1, 1)) - Math.atan((a.sliding ? 0.7 : 0.55) / dist);
    return { off, dist };
  },

  /** the view, after your own turn: pulled toward the enemy in the cone (player.js, each frame) */
  look(dt, p, c, eye, engaged) {
    const S = Settings.data, k = clamp(S.aimAssist, 0, 1);
    this.fr = 1;
    if (!this.on() || !(k > 0) || !p.alive || p.unarmed || (G.cam.mode !== 'fp' && !PlayerCtl.tpFight) || this.blind() || p.weapon.throwable) { this.tgt = null; this.vy = this.vp = 0; return; }
    const def = p.weapon, reach = def.melee ? def.range + 2.5 : (def.range || 220);
    const dir = lookDir(c.yaw, c.pitch, _asD);
    // the enemy nearest the crosshair inside the cone (the one you're on stays yours a little further out: 1.2 times)
    let best = null, bestOff = Infinity;
    for (const a of G.agents) {
      if (!a.alive || a === p || !Combat.canHurt(p, a)) continue;
      const n = this.near(p, a, eye, dir, _asP);
      if (!n || n.dist > reach) continue;
      const cone = ASSIST_CONE * (a === this.tgt ? 1.2 : 1);
      if (n.off > cone || n.off - (a === this.tgt ? 0.02 : 0) >= bestOff) continue;
      // in sight: no wall between
      const to = _asT.copy(_asP).sub(eye).divideScalar(n.dist);
      if (World.raycast(eye, to, n.dist) < n.dist - 0.4) continue;
      best = a; bestOff = n.off;
    }
    this.tgt = best;
    if (!best) { this.vy *= Math.exp(-dt / 0.08); this.vp *= Math.exp(-dt / 0.08); return; }
    this.near(p, best, eye, dir, _asP);
    const to = _asT.copy(_asP).sub(eye).normalize();
    const ey = angleDiff(c.yaw, Math.atan2(-to.x, -to.z)), ep = Math.asin(clamp(to.y, -1, 1)) - c.pitch;
    // the pull: faster the further off, up to a limit; harder aiming down sights; gentle with nothing touched.
    // Springy: its speed catches up with what it wants in a moment, so it carries on a touch past
    const e = engaged ? 1 : 0.35, ads = p.ads || 0;
    const w0 = (3.2 + 4.3 * ads) * k * e, wmax = (0.32 + 0.48 * ads) * k * e;
    const want = (err) => clamp(err * w0, -wmax, wmax);
    const s = 1 - Math.exp(-dt / 0.07);
    this.vy += (want(ey) - this.vy) * s; this.vp += (want(ep) - this.vp) * s;
    c.yaw += this.vy * dt;
    const L = PlayerCtl.pitchLimit();
    c.pitch = clamp(c.pitch + this.vp * dt, -L, L);
    // on them: your own turning slows (next frame's)
    if (bestOff < 0) this.fr = 1 - 0.35 * k;
  },

  /** Dynamic's reaction time for a weapon (ms). Rivals: much slower for the Sniper, Crossbow and Revolver (theirs
      aren't published: ours). The rest: the harder one bullet hits and the slower it fires, the longer */
  dynamicMs(def) { return ASSIST_DYN[def.id] || (def.melee ? 120 : clamp(60 + def.damage * (def.head || 1) * 2 + def.cooldown * 150, 80, 300)); },
  /** an enemy under the crosshair for the reaction time: fire (player.js). eye, dir: the shot's own */
  autoFire(dt, p, eye, dir) {
    const S = Settings.data, mode = S.autoShoot, def = p.weapon;
    const off = !this.on() || (mode !== 'on' && mode !== 'dynamic') || !p.alive || p.unarmed || def.throwable || p.nadeState
      || (G.cam.mode !== 'fp' && !PlayerCtl.tpFight) || this.blind() || (def.scope && !VM.scoped());
    if (off) { this.onT = 0; return false; }
    const reach = def.melee ? def.range + 0.4 : (def.range || 300);
    const h = Combat.hitscanAll(p, _asO.copy(eye), _asD.copy(dir), reach).list[0];
    if (!h) { this.onT = 0; return false; }
    this.onT += dt;
    const need = mode === 'dynamic' ? this.dynamicMs(def) : clamp(S.autoShootMs, 25, 1000);
    return this.onT * 1000 >= need;
  }
};
