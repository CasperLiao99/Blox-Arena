/* =====================================================================
   range.js — the shooting range (teleport in from the lobby portal).
   First person, any weapons, utilities never run out, dummies at
   25-stud steps (some strafe), damage numbers on every hit.
   M = back to the lobby, B = change weapons.
   ===================================================================== */
'use strict';

const RANGE_DUMMIES = [
  { d: 25, x: -8 }, { d: 50, x: 4 }, { d: 75, x: -4 }, { d: 100, x: 8 },
  { d: 125, x: -10 }, { d: 150, x: 2 }, { d: 175, x: 10 }, { d: 200, x: -2 },
  { d: 37.5, x: 0, mover: { range: 7, speed: 0.9 } }, { d: 87.5, x: 0, mover: { range: 9, speed: 0.7 } }
];

const Range = {
  dummies: [],

  enter() {
    UI.cover();                         // (dark at once, lifting as the range comes in)
    Lobby.exit();
    G.state = 'range';
    Combat.ffa = false;
    World.load(MAPS.range);
    FX.clearAll();
    const p = G.player;
    p.team = 'range';
    p.colors = Avatar.of(Settings.data);
    Assets.colorRig(p.rig, p.colors);
    VM.setColors(p.colors);
    p.unarmed = false;
    p.setLoadout(Settings.data.rangeLoadout);          // (the range's own four: any weapon, to try)
    p.spawn(MAPS.range.spawn);
    G.agents = [p];
    G.cam.mode = 'fp';
    G.cam.yaw = MAPS.range.spawn.yaw; G.cam.pitch = 0;
    this.dummies = [];
    const fire = MAPS.range.fireZ;
    for (const rd of RANGE_DUMMIES) {
      const a = new Agent({ name: rd.mover ? 'Moving target' : rd.d + ' studs', team: 'dummy', kind: 'dummy', unarmed: true,
        colors: { skin: '#e8e2d6', shirt: '#d65a4a', pants: '#5b6270' } });
      a.home = { x: rd.x, y: 0, z: fire - rd.d * 0.5, yaw: Math.PI };
      if (rd.mover) a.mover = { x0: rd.x, range: rd.mover.range, speed: rd.mover.speed, phase: rand(0, 6) };
      a.spawn(a.home);
      a.maxHp = a.hp = 150;
      this.dummies.push(a);
      G.agents.push(a);
    }
    Rigs.spawn(MAPS.range);               // (a Rig an admin put in the range: rigs.js)
    Inst.setScreen(MAPS.range.ui);
    UI.enterRange();
    Chat.system('Shooting range: ' + Binds.label('leave') + ' = back to the lobby, ' + Binds.label('weapons') + ' = change weapons.');     // (yours: Hotkeys)
    UI.openPicker({ mode: 'range' });
  },

  exit() {
    Rigs.clear();
    Inst.setScreen(null);
    for (const d of this.dummies) d.destroy();
    this.dummies = [];
    FX.clearAll();
  },

  backToLobby() {
    UI.cover();
    this.exit();
    Lobby.enter();
    Lobby.refreshStats();
  },

  update(dt) {
    const p = G.player;
    if (!G.uiOpen && !Chat.isTyping()) {
      if (Input.pressed('Act:leave')) { this.backToLobby(); return; }     // (Hotkeys: binds.js)
      if (Input.pressed('Act:weapons')) UI.openPicker({ mode: 'rangeChange', key: 'Act:weapons' });
    }
    PlayerCtl.update(dt);
    p.update(dt, !!G.uiOpen);
    for (const d of this.dummies) Bots.updateDummy(d, dt);
    Rigs.update(dt);
    if (!p.alive && p.deadT > 1.5) { p.spawn(MAPS.range.spawn); G.cam.yaw = 0; UI.onAmmo(); }
    Inst.tickUi(dt, p);                 // (any ProximityPrompt an admin put in the range: instances.js)
    if (G.state !== 'range') return;    // (one took you back to the lobby)
    for (const a of G.agents) a.animate(dt, a !== p || PlayerCtl.showBody());   // your body: only in third person (emote)
    PlayerCtl.placeCamera(dt);
  }
};
