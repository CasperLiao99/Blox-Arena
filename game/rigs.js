/* =====================================================================
   rigs.js — a map's Rigs (their ask, 2026-12-21: "add Rig like roblox
   studio Rig but in this studio's rig ... two types of Rig one is DPS rig
   like in the video and the other is normal rig and both rig can also set
   health like in roblox studio and also can type in "inf" which is inf").
   Put in a map in the Map Studio (studio.js: { rg, x, y, z, yaw, n, dn,
   hp, mhp, c, rs }), published with it (def.rigs: server.js sdDef), stood
   up wherever the map is walked and shot in: the lobby, the Shooting Range,
   a test in the Map Studio. Not in a match (its sides and its count are
   the match's own).
     Rig       Roblox's Rig Builder's: grey, 100 Health, its name and
               health bar over it; down, it stands again after its
               RespawnTime (0: it stays down)
     DPS Rig   the one in their video: over it its damage a second (DPS),
               the damage it's taken (Total) and a white bar, the time
               left till they start again (their correction, 2026-12-22:
               it isn't its health): full again with every hit, empty
               DPS_RESET seconds after the last. Nothing over it till
               it's hit, nothing again once the bar has run out. Health
               "inf" (Infinity) unless it's set: it never goes down. The
               DPS counts from the first hit to the last
   ===================================================================== */
'use strict';

const DPS_RESET = 3;           // seconds without a hit before the DPS and Total start again (their video: the last hit at 15.85 s, gone at 18.85 s)
const DPS_MIN = 1;             // the DPS is never over less than a second (one hit's isn't its whole damage in no time)

const Rigs = {
  list: [],                    // the Agents standing now

  init() {
    // (each hit on a DPS Rig, whoever's: counted)
    Combat.onDamage.push((v, amount) => {
      if (!v || !v.rigKind || !(amount > 0)) return;
      const now = G.t;
      if (!v.dps || now - v.dps.last >= DPS_RESET) v.dps = { t0: now, last: now, total: 0 };
      v.dps.total += amount; v.dps.last = now;
    });
  },
  /** a map's rigs stood up (def.rigs, or a Map Studio test's def), the ones there before gone */
  spawn(def) {
    if (!this.inited) { this.inited = true; this.init(); }
    this.clear();
    const list = def && Array.isArray(def.rigs) ? def.rigs : [];
    for (const [i, r] of list.slice(0, 200).entries()) {
      if (!r || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
      const t = r.t === 'd' || r.rg === 'd' ? 'd' : 'n', D = SD_RIGS[t];
      const c = Array.isArray(r.c) && r.c.length === 3 ? r.c : D.c;
      const a = new Agent({ name: (r.dn || r.n || D.n).slice(0, 32), team: 'dummy', kind: 'dummy', unarmed: true, colors: { skin: c[0], shirt: c[1], pants: c[2] } });
      a.rigKind = t; a.mapRig = true; a.rigI = i;          // (rigI: which of the map's, for its scripts: rbx_game.js)
      a.home = { x: r.x, y: +r.y || 0, z: r.z, yaw: +r.yaw || 0 };
      a.rigMax = sdHp(r.mhp, sdHp(D.mhp, 100));
      a.rigHp = Math.min(sdHp(r.hp, a.rigMax), a.rigMax);
      a.rigRs = Number.isFinite(r.rs) ? r.rs : SD_RIG_RS;
      this.up(a);
      this.list.push(a);
      G.agents.push(a);
    }
  },
  /** a rig standing (again): its Health as it was set */
  up(a) {
    a.spawn(a.home);
    a.maxHp = a.rigMax; a.hp = a.rigHp > 0 ? a.rigHp : a.rigMax;
    a.dps = null;
    a.tagHpW = undefined;
  },
  update(dt) {
    for (const a of this.list) {
      if (!a.alive) {
        a.deadT += dt;
        if (a.rigRs > 0 && !a.led && a.deadT > a.rigRs) this.up(a);          // (led: online, on a map with scripts: up again when the server says so)
        continue;
      }
      if (a.lead) { a.airTime = a.grounded ? 0 : (a.airTime || 0) + dt; continue; }          // (and put where its scripts walk it: rbx_game.js lead)
      a.wish.set(0, 0, 0);
      a.update(dt, true);
    }
  },
  clear() {
    for (const a of this.list) a.destroy();
    this.list = [];
  },
  /** the DPS Rig's sign: { dps, total, left: how much of its reset bar is left, 1 to 0 }, or null while there's none (not
      hit yet, or not for DPS_RESET seconds). The numbers stay as they were between hits (their video) */
  numbers(a) {
    const d = a.dps, left = d ? 1 - (G.t - d.last) / DPS_RESET : 0;
    if (!(left > 0)) return null;
    return { dps: d.total / Math.max(DPS_MIN, d.last - d.t0), total: d.total, left: Math.min(1, left) };
  }
};
