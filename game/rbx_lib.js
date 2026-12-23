/* =====================================================================
   rbx_lib.js — what Roblox's classes do, for the Map Studio's scripts
   (their ask, 2026-12-22; the objects themselves: rbx.js): a part's place,
   its welds, Touched; a Model's pivot; workspace:Raycast and the rest that
   ask what's where; Humanoid; TweenService, Debris, CollectionService,
   HttpService, RunService; BindableEvents, RemoteEvents (sent by
   rbx_net.js), a Sound, an Explosion; a player's Mouse, UserInputService,
   ContextActionService (told by rbx_game.js). Works on the objects alone,
   so it's the same on the server, in a player's game and in the Studio.
     What the game itself does for them, vm.host (each may be missing):
     health(hum, hp, was) (false: it isn't set), kick(player, why),
     spawn(player), move(char, part, cf), speed(part, k), push(part, k, v),
     act(o, name, args) (a Sound's 'Play', 'Stop', 'Pause', 'Resume'; an
     Explosion's 'Boom' [where, radius, pressure, seen]), binds(list),
     abs(o, k) a GUI object's AbsoluteSize..., walk(hum, point, part),
     now() milliseconds, raw(dt) before each frame. vm.net: rbx_net.js.
   ===================================================================== */
'use strict';

const RbxLib = ((L, T, R) => {
  const { LuaTable, LFn, Thread, V, fail, argErr, aN, aI, aS, aT, mkT, one, all, enc, dec, typeOf, nat, natY } = L;
  const { CLS, Inst, VM, prop, meth, methY, conv, aInst, aFn } = R, { V3, CF, v3, cf, aV3, aCF, en } = T, fr = Math.fround;
  const bool = (v, d) => (v === undefined ? d : v !== false);

  // ================================================================ parts
  const cfOf = o => { if (o.char && o.char.bones === null) settle(o.char); const c = o.p.CFrame; return c === undefined || c === null ? T.CF0 : c; }, szOf = o => { const s = o.p.Size; return s === undefined || s === null ? o.cls.m.Size.d : s; };
  /** what a part is shaped as: 'box', 'ball', 'cyl', 'wedge', 'corner' */
  const shapeOf = o => { const n = o.cls.name; if (n === 'WedgePart') return 'wedge'; if (n === 'CornerWedgePart') return 'corner'; if (n !== 'Part') return 'box'; const s = o.p.Shape; return s ? { Ball: 'ball', Cylinder: 'cyl', Wedge: 'wedge', CornerWedge: 'corner' }[s.name] || 'box' : 'box'; };

  /** the parts welded to o, it too (Roblox's assembly); just it: [o]. A body's own parts are one by themselves (their char: its joints between
      those aren't among vm.welds, so a hundred bodies cost nothing here) */
  function asm(o) {
    const vm = o.vm;
    if (o.char && o.char.bones === null) settle(o.char);
    if (!vm.weldAt) {
      const at = vm.weldAt = new Map(), put = (a, b) => { const l = at.get(a); if (l) l.push(b); else at.set(a, [b]); };
      for (const w of vm.welds) { const a = w.val('Part0'), b = w.val('Part1'); if (a && b && a !== b && w.val('Enabled') && a.top === vm.workspace && b.top === vm.workspace) { put(a, b); put(b, a); } }
    }
    if (!o.char && !vm.weldAt.has(o)) return [o];
    const out = [o], got = new Set(out), had = new Set(), add = b => { if (!got.has(b)) { got.add(b); out.push(b); } };
    for (let i = 0; i < out.length; i++) {
      const q = out[i], m = q.char;
      for (const b of vm.weldAt.get(q) || []) add(b);
      if (m && !had.has(m)) { had.add(m); for (const b of m.kids) if (b.char === m) add(b); }
    }
    return out;
  }
  const isJoint = o => o.is('WeldConstraint') || o.is('JointInstance');
  /** both what w joins are the same body's */
  const inBody = w => { const a = w.val('Part0'), b = w.val('Part1'); return !!a && !!b && !!a.char && a.char === b.char; };
  /** w holds what it joins from now on. A body one of those is a part of: put together as it is first, so what's on it is where it's on it */
  function hold(w) { const vm = w.vm; for (const k of ['Part0', 'Part1']) { const q = w.val(k); if (q && q.char && q.char.bones === null) settle(q.char); } if (!vm.welds.has(w)) { vm.welds.add(w); vm.weldAt = null; } }
  /** all that joins o to something */
  const jointsOf = o => { const l = [...o.vm.welds], m = o.char; if (m) for (const q of m.all()) if (isJoint(q) && q.top === o.vm.workspace && !o.vm.welds.has(q)) l.push(q); return l.filter(w => w.val('Part0') === o || w.val('Part1') === o); };
  /** a part put at c. alone: only it (Position's way with a WeldConstraint; what's welded to it is left, and held from there) */
  function place(o, c) {
    if (cfOf(o).leq(c)) return;
    o.p.CFrame = c;
    o.changed('CFrame');
    if (o.sig !== null) for (const k of ['Position', 'Orientation', 'Rotation']) { if (o.sig['p:' + k]) o.sig['p:' + k].fire(); if (o.sig.Changed) o.sig.Changed.fire(k); }
  }
  function moveTo(o, c) {
    const h = o.vm.host, as = o.char || (o.top === o.vm.workspace && o.vm.welds.size) ? asm(o) : null;
    // (somebody's body: the game puts them there, on their feet, and what's on them with them)
    if (o.char && h.move && o.top === o.vm.workspace) {
      const at = cfOf(o).inv(), on = as.filter(b => !b.char).map(b => [b, at.mul(cfOf(b))]);
      if (h.move(o.char, o, c)) { o.changed('CFrame'); for (const [b, r] of on) place(b, cfOf(o).mul(r)); return; }
    }
    if (as && as.length > 1) { const d = c.mul(cfOf(o).inv()); for (const b of as) if (b !== o) place(b, d.mul(cfOf(b))); }
    place(o, c);
  }
  prop('BasePart', 'CFrame', { get: cfOf, set: (o, c) => { if (!c.m.every(Number.isFinite) || !Number.isFinite(c.x + c.y + c.z)) return; moveTo(o, c); } });
  prop('BasePart', 'Position', { get: o => cfOf(o).pos(), set: (o, v) => { if (!Number.isFinite(v.x + v.y + v.z)) return; if (o.char) moveTo(o, cfOf(o).at(v)); else place(o, cfOf(o).at(v)); } });
  const r2d = a => v3(a[0] * T.deg, a[1] * T.deg, a[2] * T.deg), d2r = v => [v.x / T.deg, v.y / T.deg, v.z / T.deg];
  prop('BasePart', 'Orientation', { get: o => r2d(cfOf(o).yxz()), set: (o, v) => moveTo(o, T.ofYXZ(...d2r(v)).at(cfOf(o))) });
  prop('BasePart', 'Rotation', { get: o => r2d(cfOf(o).xyz()), set: (o, v) => moveTo(o, T.ofXYZ(...d2r(v)).at(cfOf(o))) });
  prop('BasePart', 'Size', { get: szOf, set: (o, v) => { const c = n => Math.max(0.05, Math.min(2048, Number.isFinite(n) ? n : 0.05)); v = v3(c(v.x), c(v.y), c(v.z)); if (szOf(o).leq(v)) return; o.p.Size = v; o.changed('Size'); } });
  prop('BasePart', 'BrickColor', { get: o => T.near(...(c => [c.r, c.g, c.b])(o.val('Color'))), set: (o, v) => o.set('Color', v.b.c) });
  const volume = o => { const s = szOf(o); switch (shapeOf(o)) { case 'ball': { const r = Math.min(s.x, s.y, s.z) / 2; return 4 / 3 * Math.PI * r * r * r; } case 'cyl': { const r = Math.min(s.y, s.z) / 2; return Math.PI * r * r * s.x; } case 'wedge': return s.x * s.y * s.z / 2; case 'corner': return s.x * s.y * s.z / 3; } return s.x * s.y * s.z; };
  const made = o => o.p.CustomPhysicalProperties || T.madeOf(o.val('Material'));          // (what it's made of: Roblox's table)
  prop('BasePart', 'CurrentPhysicalProperties', { get: made });
  const mass = o => (o.val('Massless') ? 0 : fr(volume(o) * made(o).a[0]));
  const massAll = o => asm(o).reduce((a, b) => a + mass(b), 0);
  prop('BasePart', 'Mass', { get: mass }); prop('BasePart', 'AssemblyMass', { get: o => (asm(o).some(b => b.val('Anchored')) ? Infinity : fr(massAll(o))) });
  prop('BasePart', 'AssemblyRootPart', { get: o => { const l = asm(o); return l.find(b => b.val('Anchored')) || l.find(b => b.char && b === b.char.val('PrimaryPart')) || o; } }); prop('BasePart', 'CenterOfMass', { get: () => T.O3 }); prop('BasePart', 'AssemblyCenterOfMass', { get: o => cfOf(o).pos() });
  prop('BasePart', 'ExtentsSize', { get: szOf }); prop('BasePart', 'ExtentsCFrame', { get: cfOf });
  // (how fast it goes: the page's physics says, where there is one: rbx_game.js; else what a script last gave it)
  const spd = k => ({ get: o => (o.vm.host.speed && o.top === o.vm.workspace && o.vm.host.speed(o, k)) || o.p[k] || T.O3, set: (o, v) => { o.p[k] = v; if (o.vm.host.push) o.vm.host.push(o, k, v); o.changed(k); } });
  prop('BasePart', 'AssemblyLinearVelocity', spd('AssemblyLinearVelocity')); prop('BasePart', 'AssemblyAngularVelocity', spd('AssemblyAngularVelocity'));
  prop('BasePart', 'Velocity', { get: o => o.val('AssemblyLinearVelocity'), set: (o, v) => o.set('AssemblyLinearVelocity', v) }); prop('BasePart', 'RotVelocity', { get: o => o.val('AssemblyAngularVelocity'), set: (o, v) => o.set('AssemblyAngularVelocity', v) });
  meth('BasePart', 'ApplyImpulse', (o, v) => { aV3(v, 1, 'ApplyImpulse'); const m = massAll(o); if (m > 0) o.set('AssemblyLinearVelocity', o.val('AssemblyLinearVelocity').add(v.mul(1 / m))); });
  meth('BasePart', 'ApplyImpulseAtPosition', (o, v) => { aV3(v, 1, 'ApplyImpulseAtPosition'); const m = massAll(o); if (m > 0) o.set('AssemblyLinearVelocity', o.val('AssemblyLinearVelocity').add(v.mul(1 / m))); });
  meth('BasePart', 'ApplyAngularImpulse', (o, v) => { aV3(v, 1, 'ApplyAngularImpulse'); const s = szOf(o), i = massAll(o) * (s.x * s.x + s.y * s.y + s.z * s.z) / 18; if (i > 0) o.set('AssemblyAngularVelocity', o.val('AssemblyAngularVelocity').add(v.mul(1 / i))); });
  meth('BasePart', 'GetMass', mass); meth('BasePart', 'GetRootPart', o => o.val('AssemblyRootPart')); meth('BasePart', 'GetRenderCFrame', cfOf);
  meth('BasePart', 'GetVelocityAtPosition', (o, p) => o.val('AssemblyLinearVelocity').add(o.val('AssemblyAngularVelocity').cross(aV3(p, 1, 'GetVelocityAtPosition').sub(cfOf(o).pos()))));
  meth('BasePart', 'GetConnectedParts', (o, deep) => mkT(asm(o))); meth('BasePart', 'IsGrounded', o => asm(o).some(b => b.val('Anchored')));
  meth('BasePart', 'GetJoints', o => mkT(jointsOf(o))); meth('BasePart', 'BreakJoints', o => { for (const w of jointsOf(o)) w.destroy(); });
  meth('BasePart', 'CanCollideWith', (o, q) => o.val('CanCollide') && aInst(q, 1, 'CanCollideWith', 'BasePart').val('CanCollide')); meth('BasePart', 'CanSetNetworkOwnership', () => true);
  for (const k of ['SetNetworkOwner', 'SetNetworkOwnershipAuto', 'MakeJoints']) meth('BasePart', k, () => undefined);
  meth('BasePart', 'GetNetworkOwner', () => undefined);
  meth('BasePart', 'Resize', (o, side, by) => { const f = T.toEnum('NormalId', side) || argErr(1, 'Resize', 'NormalId', side), n = { Right: [1, 0, 0], Top: [0, 1, 0], Back: [0, 0, 1], Left: [-1, 0, 0], Bottom: [0, -1, 0], Front: [0, 0, -1] }[f.name], s = szOf(o), d = aN(by, 2, 'Resize'); o.set('Size', v3(s.x + Math.abs(n[0]) * d, s.y + Math.abs(n[1]) * d, s.z + Math.abs(n[2]) * d)); place(o, cfOf(o).mul(cf(n[0] * d / 2, n[1] * d / 2, n[2] * d / 2))); return true; });
  meth('BasePart', 'GetClosestPointOnSurface', (o, p) => { const c = cfOf(o), s = szOf(o), q = c.ipt(aV3(p, 1, 'GetClosestPointOnSurface')), k = (n, h) => Math.max(-h, Math.min(h, n)); return c.pt(v3(k(q.x, s.x / 2), k(q.y, s.y / 2), k(q.z, s.z / 2))); });
  meth('BasePart', 'GetTouchingParts', o => mkT(over(o.vm, solid(o), 0.05, null, q => q !== o)));
  // (an Attachment: its place in the world, from what it goes by, as Roblox's: the nearest it's in of a part, an Attachment, a Model (its
  // pivot), a Camera; in none of them, the world's own)
  const attBase = o => {
    for (let p = o.parent; p; p = p.parent) { if (p.is('BasePart')) return cfOf(p); if (p.is('Attachment')) return attW(p); if (p.is('PVInstance')) return p.is('WorldRoot') ? T.CF0 : pivot(p); }
    return T.CF0;
  };
  const attCF = o => o.p.CFrame || T.CF0, attW = o => attBase(o).mul(attCF(o));
  const attSet = (o, c) => { if (attCF(o).leq(c)) return; o.p.CFrame = c; o.changed('CFrame'); };
  prop('Attachment', 'CFrame', { get: attCF, set: attSet }); prop('Attachment', 'Position', { get: o => attCF(o).pos(), set: (o, v) => attSet(o, attCF(o).at(v)) }); prop('Attachment', 'Orientation', { get: o => r2d(attCF(o).yxz()), set: (o, v) => attSet(o, T.ofYXZ(...d2r(v)).at(attCF(o))) });
  prop('Attachment', 'Rotation', { get: o => r2d(attCF(o).xyz()), set: (o, v) => attSet(o, T.ofXYZ(...d2r(v)).at(attCF(o))) });
  prop('Attachment', 'WorldCFrame', { get: attW, set: (o, c) => attSet(o, attBase(o).inv().mul(c)) });
  prop('Attachment', 'WorldPosition', { get: o => attW(o).pos(), set: (o, v) => o.set('WorldCFrame', attW(o).at(v)) }); prop('Attachment', 'WorldOrientation', { get: o => r2d(attW(o).yxz()), set: (o, v) => o.set('WorldCFrame', T.ofYXZ(...d2r(v)).at(attW(o))) });

  // ================================================================ joints: a Weld, a Motor6D (their ask, 2026-12-23)
  /** where a joint has its Part1 to its Part0: Part1.CFrame = Part0.CFrame * C0 * Transform * C1:Inverse() (a Motor's angle: round C0's own Z) */
  function joint(w) {
    let c = w.val('C0');
    if (w.turned) c = c.mul(T.ofXYZ(0, 0, w.turned));
    if (w.p.Transform) c = c.mul(w.p.Transform);
    return c.mul(w.val('C1').inv());
  }
  /** the body q is in (a character, a Rig: its Model), or null */
  const bodyOf = q => { for (let x = q; x; x = x.parent) if (x.body) return x; return null; };
  /** body m's been changed (a joint, a part of its): how it's put together is looked at again, the next time it matters */
  function jolt(m) { if (m.bones === null) return; m.bones = null; m.vm.jolted.add(m); }
  /** and that's now: its parts where its joints have them, one that nothing holds a part by itself (rbx_map.js rebody); what's drawn of it (vm.host.joints).
      Its Head off, it dies, as Roblox's do (Humanoid.RequiresNeck) */
  function settle(m) {
    const vm = m.vm, h = m.kid('Humanoid');
    vm.jolted.delete(m); m.bones = undefined;
    if (m.dead || !vm.rebody) return;
    vm.rebody(m);
    if (vm.host.joints) vm.host.joints(m);
    if (m.top === vm.workspace && h && vm.side !== 'edit' && (vm.side !== 'client' || m === vm.myChar) && h.val('Health') > 0 && !headOn(m)) h.set('Health', 0);
  }
  /** can it live as it is: its Head's on it, or it needs none */
  const headOn = m => { const h = m.kid('Humanoid'); return !h || !h.val('RequiresNeck') || m.kids.some(q => q.std === 'Head' && q.char === m); };
  const settleAll = vm => { for (const m of [...vm.jolted]) if (m.bones === null) settle(m); else vm.jolted.delete(m); };
  /** a joint's been made, changed or broken. In a body: jolt. Of parts: Part1 goes where it says it is to Part0, with what's welded to it; Part0 to
      Part1, if it's Part1 that's Anchored, or somebody's body, and Part0 isn't */
  function joined(w) {
    const vm = w.vm, a = w.val('Part0'), b = w.val('Part1'), ws = vm.workspace;
    if (vm.building) return;
    for (const q of [w, a, b]) { const m = q && q.std && bodyOf(q); if (m) jolt(m); }
    if (w.top === ws) { if (inBody(w)) vm.welds.delete(w); else hold(w); }
    if (!w.is('JointInstance') || !a || !b || a === b || !w.val('Enabled') || w.top !== ws || a.top !== ws || b.top !== ws || (a.std && b.std && bodyOf(a) === bodyOf(b))) return;
    const want = cfOf(a).mul(joint(w)), now = cfOf(b);
    if (Math.abs(want.x - now.x) + Math.abs(want.y - now.y) + Math.abs(want.z - now.z) < 1e-3 && want.m.every((x, i) => Math.abs(x - now.m[i]) < 1e-4)) return;
    // (each side by itself: what it's joined to but by this one)
    vm.welds.delete(w); vm.weldAt = null;
    const A = asm(a), rank = l => (l.some(q => q.val('Anchored')) ? 2 : l.some(q => q.char) ? 1 : 0), other = A.includes(b), ra = rank(A), rb = other ? ra : rank(asm(b));
    if (!other) { if (rb > ra) moveTo(a, now.mul(joint(w).inv())); else moveTo(b, want); }
    vm.welds.add(w); vm.weldAt = null;
  }
  const NAMEOF = (k, p) => prop('Motor6D', k, { get: o => { const q = o.val(p); return q ? q.name : ''; } });
  NAMEOF('ChildName', 'Part1'); NAMEOF('ParentName', 'Part0');
  prop('Motor', 'CurrentAngle', { get: o => fr(o.turned || 0), set: (o, v) => { if (v === (o.turned || 0) || !Number.isFinite(v)) return; o.turned = v; o.vm.turning.add(o); joined(o); o.changed('CurrentAngle'); } });
  meth('Motor', 'SetDesiredAngle', (o, v) => o.set('DesiredAngle', fr(aN(v, 1, 'SetDesiredAngle'))));
  // (its pose in what the game plays, where there's one: rbx_game.js; else what a script last gave it)
  prop('Motor6D', 'Transform', { get: o => o.p.Transform || (o.std && o.vm.host.pose && o.vm.host.pose(o)) || T.CF0, set: (o, v) => { if (!v.m.every(Number.isFinite) || !Number.isFinite(v.x + v.y + v.z) || (o.p.Transform && o.p.Transform.leq(v))) return; o.p.Transform = v; o.changed('Transform'); } });
  const active = o => { const a = o.val('Part0'), b = o.val('Part1'), ws = o.vm.workspace; return !!a && !!b && a !== b && o.val('Enabled') && o.top === ws && a.top === ws && b.top === ws; };
  prop('JointInstance', 'Active', { get: active }); prop('WeldConstraint', 'Active', { get: active });
  meth('Animator', 'GetPlayingAnimationTracks', () => mkT([]));
  /** the motors on their way to their DesiredAngle, MaxVelocity a frame (a sixtieth of a second) */
  function motors(vm, dt) {
    for (const o of [...vm.turning]) {
      const d = o.val('DesiredAngle') - (o.turned || 0), s = Math.max(0, o.val('MaxVelocity')) * dt * 60;
      if (o.dead || !d || !s) { vm.turning.delete(o); continue; }
      o.turned = Math.abs(d) <= s ? o.val('DesiredAngle') : (o.turned || 0) + Math.sign(d) * s;
      joined(o);
    }
  }
  /* Body Colors: each of its colours is the Color of the body's parts of that name (what it says is the first one's); by itself it only keeps them */
  const SKINS = { Head: ['Head'], Torso: ['UpperTorso', 'LowerTorso'] };
  for (const s of ['Left', 'Right']) { SKINS[s + 'Arm'] = [s + 'UpperArm', s + 'LowerArm', s + 'Hand']; SKINS[s + 'Leg'] = [s + 'UpperLeg', s + 'LowerLeg', s + 'Foot']; }
  const skinOf = (o, k) => { const m = o.parent && o.parent.body ? o.parent : null; return m ? SKINS[k].map(n => m.kids.find(q => q.std === n && q.char === m)).filter(Boolean) : []; }, GREY = T.rgb(163, 162, 165);
  for (const k of Object.keys(SKINS)) {
    const get = o => { const l = skinOf(o, k); return l.length ? l[0].val('Color') : o.p[k + 'Color3'] || GREY; };
    prop('BodyColors', k + 'Color3', { get, set: (o, v) => { const l = skinOf(o, k); if (l.length ? l.every(q => q.val('Color').leq(v)) : get(o).leq(v)) return; o.p[k + 'Color3'] = v; for (const q of l) q.set('Color', v); o.changed(k + 'Color3'); } });
    prop('BodyColors', k + 'Color', { get: o => { const c = get(o); return T.near(c.r, c.g, c.b); }, set: (o, v) => o.set(k + 'Color3', v.b.c) });
  }
  /** one put in a body: it's that colour from now on */
  function skins(o) { const w = Object.keys(SKINS).map(k => [k + 'Color3', o.p[k + 'Color3']]); for (const [k, v] of w) if (v) { o.p[k] = null; o.set(k, v); } }

  // ================================================================ Models: a pivot, a box round them
  const partsIn = o => { const l = o.is('BasePart') ? [o] : []; for (const c of o.all()) if (c.is('BasePart')) l.push(c); return l; };
  const prim = o => { const p = o.p.PrimaryPart; return p && p.within(o) ? p : undefined; };
  prop('Model', 'PrimaryPart', { get: prim, set: (o, v) => { if (v && !v.within(o)) fail('PrimaryPart must be a descendant of the Model'); if (o.p.PrimaryPart === v) return; o.p.PrimaryPart = v || null; o.changed('PrimaryPart'); } });
  /** the box round a Model's parts, along c's axes: { cf, size } */
  function bounds(o, c) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], inv = c.inv(), l = partsIn(o);
    if (!l.length) return { cf: c, size: T.O3 };
    for (const p of l) { const q = inv.mul(cfOf(p)), s = szOf(p), m = q.m, C = [q.x, q.y, q.z]; for (let i = 0; i < 3; i++) { const h = (Math.abs(m[i * 3]) * s.x + Math.abs(m[i * 3 + 1]) * s.y + Math.abs(m[i * 3 + 2]) * s.z) / 2; lo[i] = Math.min(lo[i], C[i] - h); hi[i] = Math.max(hi[i], C[i] + h); } }
    return { cf: c.mul(cf((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)), size: v3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) };
  }
  const own = o => o.p.PivotOffset || T.CF0;
  const pivot = o => { if (o.is('BasePart')) return cfOf(o).mul(own(o)); if (o.is('Camera')) return o.val('CFrame'); const p = prim(o); return p ? cfOf(p).mul(own(p)) : o.p.WorldPivot || bounds(o, T.CF0).cf.rot().at(bounds(o, T.CF0).cf); };
  function pivotTo(o, c) {
    if (o.is('BasePart')) { moveTo(o, c.mul(own(o).inv())); return; }
    if (o.is('Camera')) { o.set('CFrame', c); return; }
    const d = c.mul(pivot(o).inv()), pp = prim(o);
    // (somebody's body: by its HumanoidRootPart, with all that's on it; what's in the Model but on nothing, too)
    if (o.body) { const r = o.kids.find(q => q.std === 'HumanoidRootPart' && q.char === o); if (r) { const as = new Set(asm(r)), l = partsIn(o).filter(p => !as.has(p)); moveTo(r, d.mul(cfOf(r))); for (const p of l) place(p, d.mul(cfOf(p))); return; } }
    for (const p of partsIn(o)) place(p, p === pp ? c.mul(own(p).inv()) : d.mul(cfOf(p)));
    if (!pp) o.p.WorldPivot = c;
    for (const q of o.all()) if (q.is('Model') && q.p.WorldPivot) q.p.WorldPivot = d.mul(q.p.WorldPivot);
  }
  meth('PVInstance', 'GetPivot', pivot); meth('PVInstance', 'PivotTo', (o, c) => pivotTo(o, aCF(c, 1, 'PivotTo')));
  prop('Model', 'WorldPivot', { get: pivot, set: (o, c) => { o.p.WorldPivot = c; o.changed('WorldPivot'); } });
  const facing = o => { const p = prim(o); return p ? cfOf(p) : T.CF0; };
  meth('Model', 'GetBoundingBox', o => { const b = bounds(o, facing(o)); return [b.cf, b.size]; }); meth('Model', 'GetExtentsSize', o => bounds(o, facing(o)).size); meth('Model', 'GetModelSize', o => bounds(o, facing(o)).size); meth('Model', 'GetModelCFrame', o => bounds(o, facing(o)).cf);
  meth('Model', 'MoveTo', (o, p) => { const c = pivot(o); pivotTo(o, c.at(aV3(p, 1, 'MoveTo'))); }); meth('Model', 'TranslateBy', (o, v) => { const c = pivot(o); pivotTo(o, c.at(c.pos().add(aV3(v, 1, 'TranslateBy')))); });
  const noPP = (o, n) => prim(o) || fail(`Model:${n}() failed because no PrimaryPart has been set, or the PrimaryPart no longer exists. Please set Model.PrimaryPart before using this.`);
  meth('Model', 'SetPrimaryPartCFrame', (o, c) => { const p = noPP(o, 'SetPrimaryPartCFrame'), d = aCF(c, 1, 'SetPrimaryPartCFrame').mul(cfOf(p).inv()); if (p.char) { moveTo(p, c); return; } for (const q of partsIn(o)) place(q, q === p ? c : d.mul(cfOf(q))); }); meth('Model', 'GetPrimaryPartCFrame', o => cfOf(noPP(o, 'GetPrimaryPartCFrame')));
  meth('Model', 'GetScale', o => o.scale || 1);
  meth('Model', 'ScaleTo', (o, s) => { s = aN(s, 1, 'ScaleTo'); if (!(s > 0)) fail('Scale must be greater than 0'); const k = s / (o.scale || 1), c = pivot(o), i = c.inv(); for (const p of partsIn(o)) { if (p.char) continue; const q = i.mul(cfOf(p)); p.set('Size', szOf(p).mul(k)); place(p, c.mul(cf(q.x * k, q.y * k, q.z * k, q.m))); } for (const a of o.all()) if (a.is('Attachment') && !a.std) attSet(a, attCF(a).at(attCF(a).pos().mul(k))); o.scale = s; });          // (a body stays as big as the game's are)
  meth('Model', 'BreakJoints', o => { for (const p of o.all()) if (p.is('Humanoid')) p.set('Health', 0); }); meth('Model', 'MakeJoints', () => undefined);

  // ================================================================ what's where: rays, boxes, touching
  /** a part's solid: its middle c, half sizes, kind; r the ball round it */
  function solid(o, c, s) { c = c || cfOf(o); s = s || szOf(o); const k = o ? shapeOf(o) : 'box', x = s.x / 2, y = s.y / 2, z = s.z / 2; return { o, c, k, x, y, z, r: k === 'ball' ? Math.min(x, y, z) : Math.sqrt(x * x + y * y + z * z), h: null }; }
  /** its planes in its own frame [nx, ny, nz, d] (n.p <= d inside); a cylinder's round side as 24 */
  function planes(S) {
    const { x, y, z, k } = S, P = [[0, -1, 0, y]];
    if (k === 'wedge') { const l = Math.hypot(y, z); P.push([1, 0, 0, x], [-1, 0, 0, x], [0, 0, 1, z], [0, z / l, -y / l, 0]); }
    else if (k === 'corner') { const a = Math.hypot(x, y), b = Math.hypot(z, y); P.push([1, 0, 0, x], [0, 0, -1, z], [-y / a, x / a, 0, 0], [0, z / b, y / b, 0]); }
    else if (k === 'cyl') { const R = Math.min(y, z); P.length = 0; P.push([1, 0, 0, x], [-1, 0, 0, x]); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; P.push([0, Math.cos(a), Math.sin(a), R]); } }
    else P.push([0, 1, 0, y], [1, 0, 0, x], [-1, 0, 0, x], [0, 0, 1, z], [0, 0, -1, z]);
    return P;
  }
  /** its corners in the world, and the ways its faces look and its edges run: two solids apart along none of them (or of the
      edges crossed) are touching */
  function hull(S) {
    if (S.h) return S.h;
    const { x, y, z, k, c } = S, P = [], N = [], G = [], m = c.m, X = v3(m[0], m[3], m[6]), Y = v3(m[1], m[4], m[7]), Z = v3(m[2], m[5], m[8]);
    if (k === 'cyl') { const R = Math.min(y, z), q = R / Math.cos(Math.PI / 12); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 12, u = Math.cos(a) * q, w = Math.sin(a) * q; P.push([-x, u, w], [x, u, w]); if (i < 6) { N.push(c.vec(v3(0, Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)))); } } N.push(X); G.push(X); }
    else if (k === 'wedge') { P.push([-x, -y, -z], [x, -y, -z], [-x, -y, z], [x, -y, z], [-x, y, z], [x, y, z]); N.push(X, Y, Z, c.vec(v3(0, z, -y).unit())); G.push(X, Y, Z, c.vec(v3(0, y, z).unit())); }
    else if (k === 'corner') { P.push([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [x, y, -z]); N.push(X, Y, Z, c.vec(v3(-y, x, 0).unit()), c.vec(v3(0, z, y).unit())); G.push(X, Y, Z, c.vec(v3(x, y, 0).unit()), c.vec(v3(0, y, -z).unit()), c.vec(v3(x, y, -z).unit())); }
    else { for (let i = 0; i < 8; i++) P.push([i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z]); N.push(X, Y, Z); G.push(X, Y, Z); }
    return (S.h = { P: P.map(p => c.pt({ x: p[0], y: p[1], z: p[2] })), N, G });
  }
  /** how far p is from solid S (0: in it) */
  function gap(S, p) {
    const q = S.c.ipt(p);
    if (S.k === 'ball') return Math.max(0, q.len() - S.r);
    if (S.k === 'box') return Math.hypot(Math.max(0, Math.abs(q.x) - S.x), Math.max(0, Math.abs(q.y) - S.y), Math.max(0, Math.abs(q.z) - S.z));
    let d = 0;
    for (const [a, b, c, e] of planes(S)) d = Math.max(d, a * q.x + b * q.y + c * q.z - e);
    return Math.max(d, Math.hypot(Math.max(0, Math.abs(q.x) - S.x), Math.max(0, Math.abs(q.y) - S.y), Math.max(0, Math.abs(q.z) - S.z)));
  }
  /** do two solids touch (within t studs)? */
  function meet(A, B, t) {
    const dx = A.c.x - B.c.x, dy = A.c.y - B.c.y, dz = A.c.z - B.c.z, r = A.r + B.r + t;
    if (dx * dx + dy * dy + dz * dz > r * r) return false;
    if (A.k === 'ball') return gap(B, A.c) <= A.r + t;
    if (B.k === 'ball') return gap(A, B.c) <= B.r + t;
    const a = hull(A), b = hull(B), apart = (x, y, z) => {
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l < 1e-6) return false;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const p of a.P) { const d = p.x * x + p.y * y + p.z * z; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      for (const p of b.P) { const d = p.x * x + p.y * y + p.z * z; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      return a0 > b1 + t * l || b0 > a1 + t * l;
    };
    for (const n of a.N) if (apart(n.x, n.y, n.z)) return false;
    for (const n of b.N) if (apart(n.x, n.y, n.z)) return false;
    for (const e of a.G) for (const f of b.G) if (apart(e.y * f.z - e.z * f.y, e.z * f.x - e.x * f.z, e.x * f.y - e.y * f.x)) return false;
    return true;
  }
  /** a ray (from o, the way d, normalised, l long; fat: a ball that wide along it) on solid S: { t, n } or null. One that starts in it doesn't meet it */
  function ray(S, o, d, l, fat) {
    const ex = S.c.x - o.x, ey = S.c.y - o.y, ez = S.c.z - o.z, a = ex * d.x + ey * d.y + ez * d.z, R = S.r + (fat || 0);
    if (a < -R || a > l + R || ex * ex + ey * ey + ez * ez - a * a > R * R) return null;
    if (S.k === 'ball') { const h = R * R - (ex * ex + ey * ey + ez * ez - a * a), t = a - Math.sqrt(Math.max(0, h)); if (t < 0 || t > l) return null; return { t, n: v3(o.x + d.x * t - S.c.x, o.y + d.y * t - S.c.y, o.z + d.z * t - S.c.z).unit() }; }
    const p = S.c.ipt(o), w = S.c.ivec(d);
    let t0 = -Infinity, t1 = Infinity, n = null;
    for (const q of planes(S)) {
      const den = q[0] * w.x + q[1] * w.y + q[2] * w.z, dist = q[3] + (fat || 0) - (q[0] * p.x + q[1] * p.y + q[2] * p.z);
      if (Math.abs(den) < 1e-9) { if (dist < 0) return null; continue; }
      const t = dist / den;
      if (den < 0) { if (t > t0) { t0 = t; n = q; } } else if (t < t1) t1 = t;
      if (t0 > t1) return null;
    }
    return t0 < 0 || t0 > l || !n ? null : { t: t0, n: S.c.vec({ x: n[0], y: n[1], z: n[2] }) };
  }
  /** which parts RaycastParams or OverlapParams let through (null: all) */
  function filter(P, solidOnly) {
    if (P === undefined || P === null) return o => o.val('CanQuery');
    const set = new Set(P.v.FilterDescendantsInstances.a), inc = P.v.FilterType.name === 'Include', cc = P.v.RespectCanCollide === true;
    const has = o => { for (let q = o; q; q = q.parent) if (set.has(q)) return true; return false; };
    return o => o.val('CanQuery') && (!cc || o.val('CanCollide')) && (set.size ? has(o) === inc : !inc);
  }
  const aP = (v, i, f) => (v === undefined || v instanceof T.PR ? v : argErr(i, f, 'RaycastParams', v));
  function cast(vm, o, dir, ok, fat) {
    const l = dir.len();
    if (!(l > 0)) return undefined;
    const d = dir.mul(1 / l);
    let best = null, at = null;
    for (const p of vm.parts) { const h = ray(solid(p), o, d, best ? best.t : l, fat); if (h && (!best || h.t < best.t) && ok(p)) { best = h; at = p; } }
    return best ? new T.RR(best.t, at, v3(o.x + d.x * best.t - (fat ? best.n.x * fat : 0), o.y + d.y * best.t - (fat ? best.n.y * fat : 0), o.z + d.z * best.t - (fat ? best.n.z * fat : 0)), best.n, at.val('Material')) : undefined;
  }
  const over = (vm, S, t, P, ok) => { const f = filter(P), out = [], max = P && P.v.MaxParts > 0 ? P.v.MaxParts : Infinity; for (const p of vm.parts) { if (out.length >= max) break; if ((!ok || ok(p)) && f(p) && meet(solid(p), S, t)) out.push(p); } return out; };
  const W = (n, f) => meth('WorldRoot', n, f);
  W('Raycast', (o, a, d, P) => cast(o.vm, aV3(a, 1, 'Raycast'), aV3(d, 2, 'Raycast'), filter(aP(P, 3, 'Raycast'))));
  W('Spherecast', (o, a, r, d, P) => cast(o.vm, aV3(a, 1, 'Spherecast'), aV3(d, 3, 'Spherecast'), filter(aP(P, 4, 'Spherecast')), aN(r, 2, 'Spherecast')));
  W('Blockcast', (o, c, s, d, P) => cast(o.vm, aCF(c, 1, 'Blockcast').pos(), aV3(d, 3, 'Blockcast'), filter(aP(P, 4, 'Blockcast')), Math.min(aV3(s, 2, 'Blockcast').x, s.y, s.z) / 2));
  W('GetPartBoundsInBox', (o, c, s, P) => mkT(over(o.vm, solid(null, aCF(c, 1, 'GetPartBoundsInBox'), aV3(s, 2, 'GetPartBoundsInBox')), 0, aP(P, 3, 'GetPartBoundsInBox'))));
  W('GetPartBoundsInRadius', (o, p, r, P) => { aV3(p, 1, 'GetPartBoundsInRadius'); const S = { o: null, c: cf(p.x, p.y, p.z), k: 'ball', x: 0, y: 0, z: 0, r: aN(r, 2, 'GetPartBoundsInRadius'), h: null }; return mkT(over(o.vm, S, 0, aP(P, 3, 'GetPartBoundsInRadius'))); });
  W('GetPartsInPart', (o, p, P) => mkT(over(o.vm, solid(aInst(p, 1, 'GetPartsInPart', 'BasePart')), 0, aP(P, 2, 'GetPartsInPart'), q => q !== p)));
  W('ArePartsTouchingOthers', (o, l, t) => aT(l, 1, 'ArePartsTouchingOthers').a.some(p => over(o.vm, solid(p), t === undefined ? 0 : t, null, q => q !== p && !l.a.includes(q)).length > 0));
  W('BulkMoveTo', (o, l, c) => { aT(l, 1, 'BulkMoveTo').a.forEach((p, i) => { if (p instanceof Inst && aT(c, 2, 'BulkMoveTo').a[i] instanceof CF) place(p, c.a[i]); }); });
  // (the old ways)
  const oldRay = (o, r, ok) => { const h = cast(o.vm, r.o, r.d, ok); return h ? [h.i, h.p, h.n, h.mt0] : [undefined, r.o.add(r.d), T.O3, en('Material', 'Air')]; }, inList = l => { const s = new Set(l ? l.a : []); return p => { for (let q = p; q; q = q.parent) if (s.has(q)) return true; return false; }; };
  W('FindPartOnRay', (o, r, ig) => oldRay(o, r, p => !ig || (p !== ig && !p.within(ig)))); W('FindPartOnRayWithIgnoreList', (o, r, l) => { const f = inList(l); return oldRay(o, r, p => !f(p)); }); W('FindPartOnRayWithWhitelist', (o, r, l) => oldRay(o, r, inList(l)));
  const inReg = (o, r, ok, n) => { const c = r.lget('CFrame'), s = r.lget('Size'); return mkT(over(o.vm, solid(null, c, s), 0, null, ok).slice(0, n || 20)); };
  W('FindPartsInRegion3', (o, r, ig, n) => inReg(o, r, p => !ig || (p !== ig && !p.within(ig)), n)); W('FindPartsInRegion3WithIgnoreList', (o, r, l, n) => { const f = inList(l); return inReg(o, r, p => !f(p), n); }); W('FindPartsInRegion3WithWhiteList', (o, r, l, n) => inReg(o, r, inList(l), n));
  for (const k of ['RegisterCollisionGroup', 'UnregisterCollisionGroup', 'CollisionGroupSetCollidable']) W(k, () => undefined);
  meth('Workspace', 'GetServerTimeNow', o => (o.vm.host.now ? o.vm.host.now() : Date.now()) / 1000); prop('Workspace', 'DistributedGameTime', { get: o => o.vm.time }); meth('Workspace', 'GetRealPhysicsFPS', () => 60);

  /* Touched and TouchEnded: of the parts someone listens to, each frame, which others are at them now that weren't, one of the
     two loose (a player's body, a part that isn't Anchored): as Roblox's, two Anchored ones never touch */
  const loose = o => !!o.char || !asm(o).some(b => b.val('Anchored'));
  function touches(vm) {
    if (!vm.touchy.size) return;
    let mv = null;
    // (someone walking into a wall stops 0.9 studs from it, the game's own body being that wide all round: what's drawn is thinner front
    // to back, and wouldn't touch it)
    const S = new Map(), sol = o => { let s = S.get(o); if (!s) { S.set(o, s = solid(o)); if (o.char && s.z < 0.95) { s.z = 0.95; s.r = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z); } } return s; };
    for (const p of [...vm.touchy]) {
      const was = p.touch || (p.touch = new Set()), now = new Set();
      if (p.top === vm.workspace && p.val('CanTouch')) {
        if (!mv) mv = [...vm.parts].filter(loose);
        const A = sol(p), mine = p.char;
        for (const q of loose(p) ? vm.parts : mv) if (q !== p && (!mine || q.char !== mine) && meet(sol(q), A, 0.06) && q.val('CanTouch') && !(vm.welds.size && asm(p).includes(q))) now.add(q);
      }
      p.touch = now;
      for (const q of now) if (!was.has(q)) p.fire('Touched', q);
      for (const q of was) if (!now.has(q)) p.fire('TouchEnded', q);
    }
  }

  // ================================================================ people
  prop('Humanoid', 'Health', { set: (o, v) => {
    v = Math.max(0, Math.min(v, o.val('MaxHealth')));
    if (v !== v) return;
    const was = o.val('Health');
    if (v === was || (was <= 0 && o.deadNow)) return;
    if (o.vm.host.health) { if (o.vm.host.health(o, v, was) === false) return; }
    hurt(o, v);
  } });
  /** a Humanoid's Health is v now (a script's doing, or the game's own: rbx_game.js) */
  function hurt(o, v) { const was = o.val('Health'); if (was === v) return; o.p.Health = v; o.changed('Health'); o.fire('HealthChanged', v); if (v > 0) o.deadNow = false; else if (!o.deadNow) { o.deadNow = true; o.fire('Died'); } }
  prop('Humanoid', 'MaxHealth', { set: (o, v) => { if (o.val('MaxHealth') === v) return; o.p.MaxHealth = v; o.changed('MaxHealth'); if (o.val('Health') > v) o.set('Health', v); } });
  prop('Humanoid', 'RootPart', { get: o => (o.parent && o.parent.find('HumanoidRootPart')) || undefined }); prop('Humanoid', 'MoveDirection', { get: o => o.going || T.O3 });
  meth('Humanoid', 'TakeDamage', (o, n) => { if (o.parent && o.parent.kids.some(k => k.cls.name === 'ForceField')) return; o.set('Health', o.val('Health') - aN(n, 1, 'TakeDamage')); });
  meth('Humanoid', 'GetState', o => o.state || en('HumanoidStateType', o.deadNow ? 'Dead' : 'Running')); meth('Humanoid', 'GetMoveVelocity', o => o.going ? o.going.mul(o.val('WalkSpeed')) : T.O3);
  meth('Humanoid', 'ChangeState', (o, s) => { const e = T.toEnum('HumanoidStateType', s); if (e && e.name === 'Dead') o.set('Health', 0); else if (e && e.name === 'Jumping') o.set('Jump', true); });
  // (walks there: the page's game does, rbx_game.js; MoveToFinished says when: true there, false after 8 seconds)
  meth('Humanoid', 'MoveTo', (o, p, part) => { aV3(p, 1, 'MoveTo'); if (part !== undefined) aInst(part, 2, 'MoveTo', 'BasePart'); o.p.WalkToPoint = p; o.p.WalkToPart = part || null; if (o.vm.host.walk) o.vm.host.walk(o, p, part || null, null); });
  meth('Humanoid', 'Move', (o, d) => { aV3(d, 1, 'Move'); if (o.vm.host.walk) o.vm.host.walk(o, null, null, d); });
  /** what it stands on (Air: nothing) */
  prop('Humanoid', 'FloorMaterial', { get: o => { const r = o.parent && o.parent.find('HumanoidRootPart'), c = r && cast(o.vm, cfOf(r).pos(), v3(0, -3.4, 0), q => q.char !== o.parent && q.val('CanCollide')); return c ? c.mt : en('Material', 'Air'); } });
  // (which of its parts one is)
  const LIMB = n => (n === 'Head' ? 'Head' : /Torso$/.test(n) ? 'Torso' : /^(Left|Right)(Upper|Lower)?(Arm|Hand|Leg|Foot)$/.test(n) ? n.replace(/Upper|Lower/, '').replace('Hand', 'Arm').replace('Foot', 'Leg') : 'Unknown');
  meth('Humanoid', 'GetLimb', (o, p) => { aInst(p, 1, 'GetLimb', 'Instance'); return en('Limb', p.std && p.char === o.parent ? LIMB(p.std) : 'Unknown'); });
  meth('Humanoid', 'GetBodyPartR15', (o, p) => { aInst(p, 1, 'GetBodyPartR15', 'Instance'); return en('BodyPartR15', p.std && p.char === o.parent ? (p.std === 'HumanoidRootPart' ? 'RootPart' : p.std) : 'Unknown'); });
  meth('Humanoid', 'GetAccessories', () => mkT([])); meth('Humanoid', 'UnequipTools', () => undefined); meth('Humanoid', 'SetStateEnabled', () => undefined); meth('Humanoid', 'GetStateEnabled', () => true); meth('Humanoid', 'GetPlayingAnimationTracks', () => mkT([]));
  meth('Players', 'GetPlayers', o => mkT(o.kids.filter(k => k.cls.name === 'Player'))); prop('Players', 'NumPlayers', { get: o => o.kids.filter(k => k.cls.name === 'Player').length });
  meth('Players', 'GetPlayerFromCharacter', (o, c) => (c === undefined ? undefined : o.kids.find(p => p.cls.name === 'Player' && p.val('Character') === c))); meth('Players', 'GetPlayerByUserId', (o, n) => o.kids.find(p => p.cls.name === 'Player' && p.val('UserId') === aN(n, 1, 'GetPlayerByUserId')));
  prop('Players', 'LocalPlayer', { get: o => o.vm.me || undefined });
  meth('Player', 'Kick', (o, why) => { if (o.vm.host.kick) o.vm.host.kick(o, why === undefined ? '' : aS(why, 1, 'Kick')); }); for (const k of ['LoadCharacter', 'LoadCharacterAsync']) meth('Player', k, o => { if (o.vm.side === 'client') fail(`${k} can only be called by the backend server`); if (o.vm.host.spawn) o.vm.host.spawn(o); });
  /** what a body's doing now, told to its Humanoids: StateChanged, Jumping, FreeFalling, Running, MoveDirection. b: what they were told last
      ({ st, stT, spd }); w: { up (alive), on (its feet on something), x, y, z (its speed, studs a second), go (the way it wants, a V3) }; now: seconds */
  function told(b, hums, w, now) {
    const v = Math.hypot(w.x, w.z), ran = w.on && w.up && (Math.abs(v - b.spd) > 0.5 || (v < 0.1 && b.spd >= 0.1));
    let st = !w.up ? 'Dead' : w.on ? 'Running' : 'Freefall';
    if (st === 'Freefall' && ((b.st === 'Running' && w.y > 4) || (b.st === 'Jumping' && now - b.stT < 0.12))) st = 'Jumping';
    if (st === 'Running' && (b.st === 'Freefall' || b.st === 'Jumping')) st = 'Landed';
    for (const h of hums) {
      if (!h || h.dead) continue;
      if (st !== b.st) {
        const e = en('HumanoidStateType', st);
        h.fire('StateChanged', h.state || en('HumanoidStateType', b.st), e); h.state = e;
        if (st === 'Jumping') h.fire('Jumping', true);
        if (st === 'Freefall') h.fire('FreeFalling', true); else if (b.st === 'Freefall') h.fire('FreeFalling', false);
      }
      if (ran) h.fire('Running', v < 0.1 ? 0 : v);
      if (!w.go.leq(h.going || T.O3)) { h.going = w.go; if (h.sig && h.sig['p:MoveDirection']) h.sig['p:MoveDirection'].fire(); }
    }
    if (ran) b.spd = v < 0.1 ? 0 : v;
    if (st !== b.st) { b.st = st; b.stT = now; }
  }
  const WALK = 8;            // seconds a Humanoid:MoveTo has to get there (Roblox's)
  /** the way a Humanoid told to go somewhere goes now, from (x, z), studs: { x, z }, no longer than 1. g: { h, p (on part, if there's one), t } of
      MoveTo, { h, dir } of Move. null: that's it (MoveToFinished says whether it's there: within near studs) */
  function way(g, x, z, dt, near) {
    if (g.dir) { const l = Math.max(1, Math.hypot(g.dir.x, g.dir.z)); return { x: g.dir.x / l, z: g.dir.z / l }; }
    const p = g.part && !g.part.dead ? cfOf(g.part).pt(g.p) : g.p, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    g.t += dt;
    if (d < near || g.t > WALK) { g.h.fire('MoveToFinished', d < near); return null; }
    return { x: dx / d, z: dz / d };
  }
  meth('Player', 'DistanceFromCharacter', (o, p) => { const c = o.val('Character'), h = c && c.find('Head'); return h ? fr(cfOf(h).pos().sub(aV3(p, 1, 'DistanceFromCharacter')).len()) : 0; }); meth('Player', 'HasAppearanceLoaded', () => true); meth('Player', 'GetNetworkPing', o => (o.ping || 0) / 1000);
  meth('Player', 'GetMouse', o => (o === o.vm.me ? o.vm.mouse : undefined)); meth('Player', 'GetJoinData', () => new LuaTable());
  /* a player's side: Team, TeamColor and Neutral go together, whichever of them is set. In a match with sides they're the game's own (rbx_net.js team);
     a script may change them, the match's count doesn't */
  const sided = (o, t, c, n) => {
    const was = o.val('Team') || null;
    t = t || null;
    for (const [k, v] of [['Team', t], ['TeamColor', c], ['Neutral', n]]) { const w = o.val(k); if (w === v || (w && w.leq && v && w.leq(v)) || (!w && !v && k === 'Team')) continue; o.p[k] = v; o.changed(k); }
    if (was === t) return;
    if (was) was.fire('PlayerRemoved', o);
    if (t) t.fire('PlayerAdded', o);
  };
  const ofCol = (o, c) => o.vm.service('Teams').kids.find(k => k.cls.name === 'Team' && k.val('TeamColor').leq(c));
  prop('Player', 'Team', { set: (o, t) => sided(o, t, t ? t.val('TeamColor') : o.val('TeamColor'), !t) });
  prop('Player', 'TeamColor', { set: (o, c) => { const t = ofCol(o, c); sided(o, t, c, !t); } });
  prop('Player', 'Neutral', { set: (o, v) => sided(o, v ? null : ofCol(o, o.val('TeamColor')), o.val('TeamColor'), v) });
  meth('Teams', 'GetTeams', o => mkT(o.kids.filter(k => k.cls.name === 'Team'))); meth('Team', 'GetPlayers', o => mkT(o.vm.service('Players').kids.filter(p => p.cls.name === 'Player' && p.val('Team') === o)));

  // ================================================================ services that need nothing of the game
  const say = f => (o, ...a) => f(o, ...a);
  meth('RunService', 'IsServer', o => o.vm.side !== 'client'); meth('RunService', 'IsClient', o => o.vm.side !== 'server'); meth('RunService', 'IsStudio', o => o.vm.studio); meth('RunService', 'IsRunning', o => o.vm.side !== 'edit'); meth('RunService', 'IsRunMode', () => false); meth('RunService', 'IsEdit', o => o.vm.side === 'edit');
  meth('RunService', 'BindToRenderStep', (o, n, pr, f) => { if (o.vm.side !== 'client') fail('RunService:BindToRenderStep can only be called from the client'); const l = o.vm.bound || (o.vm.bound = []); l.push({ n: aS(n, 1, 'BindToRenderStep'), pr: aN(typeof pr === 'object' ? pr.v : pr, 2, 'BindToRenderStep'), f: aFn(f), C: V.th && V.th.C }); l.sort((a, b) => a.pr - b.pr); });
  meth('RunService', 'UnbindFromRenderStep', (o, n) => { const l = o.vm.bound || []; o.vm.bound = l.filter(b => b.n !== n); });
  // ---- TweenService
  prop('Tween', 'Instance', { get: o => o.tw.o }); prop('Tween', 'TweenInfo', { get: o => o.tw.info }); prop('TweenBase', 'PlaybackState', { get: o => en('PlaybackState', o.tw.st) });
  meth('TweenService', 'Create', (s, o, info, props) => {
    aInst(o, 1, 'Create'); if (!(info instanceof T.TI)) argErr(2, 'Create', 'TweenInfo', info); aT(props, 3, 'Create');
    const want = [];
    for (const [k, v] of props.h || []) {
      const m = typeof k === 'string' ? o.cls.m[k] : undefined;
      if (!m || m.k !== 'p') fail(`TweenService:Create no property named '${typeof k === 'string' ? k : L.tostr(k)}' for object '${o.name}'`);
      const to = conv(m.t, v, w => fail(`TweenService:Create property named '${k}' cannot be tweened due to type mismatch (property is a '${{ number: 'float' }[w] || w}', but given type is '${typeOf(v)}')`));
      if (T.mix(to, to, 0) === undefined) fail(`TweenService:Create property named '${k}' on object '${o.name}' is not a data type that can be tweened`);
      want.push([m, to]);
    }
    const t = s.vm.make('Tween');
    t.tw = { o, info, want, from: null, at: 0, st: 'Begin' };
    return t;
  });
  function tween(vm, t, dt) {
    const w = t.tw, i = w.info;
    if (w.o.dead && !w.o.vm) return true;
    w.at += dt;
    let x = w.at - i.dl;
    if (x < 0) { w.st = 'Delayed'; return false; }
    if (!w.from) { w.from = w.want.map(([m]) => w.o.val(m.n)); }
    w.st = 'Playing';
    const one0 = i.rv ? i.t * 2 : i.t, n = i.n < 0 ? Infinity : i.n + 1;
    let k = one0 > 0 ? Math.floor(x / one0) : n, end = k >= n;
    x = end ? one0 : x - k * one0;
    let q = i.t > 0 ? (i.rv && x > i.t ? (one0 - x) / i.t : x / i.t) : i.rv ? 0 : 1;
    q = T.ease(Math.max(0, Math.min(1, q)), i.st.name, i.di.name);
    w.want.forEach(([m, to], j) => w.o.put(m, q === 1 ? to : q === 0 ? w.from[j] : conv(m.t, T.mix(w.from[j], to, q), () => w.from[j])));
    if (end) { w.st = 'Completed'; w.from = null; w.at = 0; t.fire('Completed', en('PlaybackState', 'Completed')); }
    return end;
  }
  meth('TweenBase', 'Play', t => { const vm = t.vm, w = t.tw; if (w.st === 'Playing' || w.st === 'Delayed') return; if (w.st !== 'Paused') { w.at = 0; w.from = null; }
    // (another tween of the same property gives way to it)
    for (const q of [...vm.tweens]) if (q !== t && q.tw.o === w.o && q.tw.want.some(([m]) => w.want.some(([k]) => k.n === m.n))) { vm.tweens.delete(q); q.tw.st = 'Cancelled'; q.fire('Completed', en('PlaybackState', 'Cancelled')); }
    w.st = 'Playing'; vm.tweens.add(t); });
  meth('TweenBase', 'Pause', t => { if (t.vm.tweens.delete(t)) t.tw.st = 'Paused'; }); meth('TweenBase', 'Cancel', t => { const on = t.vm.tweens.delete(t); if (on || t.tw.st === 'Paused') { t.tw.st = 'Cancelled'; t.tw.from = null; t.tw.at = 0; t.fire('Completed', en('PlaybackState', 'Cancelled')); } });
  meth('TweenService', 'GetValue', (s, a, st, di) => fr(T.ease(Math.max(0, Math.min(1, aN(a, 1, 'GetValue'))), (T.toEnum('EasingStyle', st) || argErr(2, 'GetValue', 'EasingStyle', st)).name, (T.toEnum('EasingDirection', di) || argErr(3, 'GetValue', 'EasingDirection', di)).name)));
  // (a GUI object's own old ones)
  const guiTween = (o, want, di, st, t, ov, cb) => {
    const tw = o.vm.make('Tween'), info = new T.TI(t === undefined ? 1 : aN(t, 3, 'TweenPosition'), T.toEnum('EasingStyle', st === undefined ? 'Quad' : st), T.toEnum('EasingDirection', di === undefined ? 'Out' : di), 0, false, 0);
    if (!bool(ov, false) && [...o.vm.tweens].some(q => q.tw.o === o && q.tw.want.some(([m]) => want.some(([k]) => k.n === m.n)))) return false;
    tw.tw = { o, info, want, from: null, at: 0, st: 'Begin' };
    const C = V.th && V.th.C;
    if (cb instanceof LFn) tw.signal('Completed').connect(e => o.vm.run(new Thread(cb, C), [e === undefined ? undefined : en('TweenStatus', e.name === 'Completed' ? 'Completed' : 'Canceled')]));
    L.one(tw.cls.m.Play.f.n(tw));
    return true;
  };
  const U = (o, k, v, i, f) => [o.cls.m[k], v instanceof T.U2 ? v : argErr(i, f, 'UDim2', v)];
  meth('GuiObject', 'TweenPosition', (o, p, ...a) => guiTween(o, [U(o, 'Position', p, 1, 'TweenPosition')], ...a)); meth('GuiObject', 'TweenSize', (o, s, ...a) => guiTween(o, [U(o, 'Size', s, 1, 'TweenSize')], ...a)); meth('GuiObject', 'TweenSizeAndPosition', (o, s, p, ...a) => guiTween(o, [U(o, 'Size', s, 1, 'TweenSizeAndPosition'), U(o, 'Position', p, 2, 'TweenSizeAndPosition')], ...a));
  // ---- Debris, CollectionService, HttpService
  meth('Debris', 'AddItem', (s, o, t) => { aInst(o, 1, 'AddItem'); s.vm.after(t === undefined ? 10 : aN(t, 2, 'AddItem'), () => { if (!o.dead) o.destroy(); }); });
  const CO = (n, f) => meth('CollectionService', n, f);
  CO('AddTag', (s, o, t) => aInst(o, 1, 'AddTag').tag(aS(t, 2, 'AddTag'), true)); CO('RemoveTag', (s, o, t) => aInst(o, 1, 'RemoveTag').tag(aS(t, 2, 'RemoveTag'), false)); CO('HasTag', (s, o, t) => !!aInst(o, 1, 'HasTag').tags && o.tags.has(aS(t, 2, 'HasTag'))); CO('GetTags', (s, o) => mkT(aInst(o, 1, 'GetTags').tags ? [...o.tags] : []));
  CO('GetTagged', (s, t) => mkT([...(s.vm.tagIdx.get(aS(t, 1, 'GetTagged')) || [])])); CO('GetAllTags', s => mkT([...s.vm.tagIdx].filter(([, q]) => q.size).map(([t]) => t)));
  const tagSig = (s, t, k) => { let g = s.vm.tagSig.get(k + t); if (!g) s.vm.tagSig.set(k + t, g = new R.Signal(s.vm, t)); return g; };
  CO('GetInstanceAddedSignal', (s, t) => tagSig(s, aS(t, 1, 'GetInstanceAddedSignal'), '+')); CO('GetInstanceRemovedSignal', (s, t) => tagSig(s, aS(t, 1, 'GetInstanceRemovedSignal'), '-'));
  /* ---- the Studio's own: only the Command Bar has them (side 'edit': vm.host is rbx_edit.js's; in a test, Selection alone: studiolive.js run):
     Selection, ChangeHistoryService */
  const plug = (o, n) => (o.vm.side === 'edit' || (o.vm.host.sel && o.cls.name === 'Selection') ? o.vm.host : fail(`The current thread cannot call '${n}' (lacking capability Plugin)`)), listOf = (t, n) => aT(t, 1, n).a.filter(q => q instanceof Inst && !q.dead);
  const SE = (n, f) => meth('Selection', n, (s, t) => f(plug(s, n), n === 'Get' ? null : listOf(t, n)));
  SE('Get', h => mkT(h.sel())); SE('Set', (h, l) => { h.pick(l); }); SE('Add', (h, l) => { const s = h.sel(); h.pick(s.concat(l.filter(q => !s.includes(q)))); }); SE('Remove', (h, l) => { h.pick(h.sel().filter(q => !l.includes(q))); });
  const CH = (n, f) => meth('ChangeHistoryService', n, (s, ...a) => f(plug(s, n), ...a));
  CH('SetWaypoint', (h, n) => { aS(n, 1, 'SetWaypoint'); h.mark(); }); CH('Undo', h => { h.undo(1); }); CH('Redo', h => { h.undo(-1); }); CH('GetCanUndo', h => h.can(1)); CH('GetCanRedo', h => h.can(-1)); CH('ResetWaypoints', h => { h.forget(); }); CH('SetEnabled', () => undefined);
  CH('TryBeginRecording', (h, n) => { aS(n, 1, 'TryBeginRecording'); return h.rec(); }); CH('IsRecordingInProgress', (h, id) => h.recOn(id)); CH('FinishRecording', (h, id, op) => { h.recEnd(aS(id, 1, 'FinishRecording'), (T.toEnum('FinishRecordingOperation', op) || argErr(2, 'FinishRecording', 'FinishRecordingOperation', op)).name); });
  function toJson(v, d) {
    if (d > 60) fail('Can\'t convert to JSON');
    if (v === undefined) return null;
    if (typeof v === 'string') return dec(v);
    if (typeof v === 'number') return Number.isFinite(v) ? v : fail('Can\'t convert to JSON');
    if (typeof v === 'boolean') return v;
    if (!(v instanceof LuaTable)) return null;
    if (v.h === null || !v.h.size) return v.a.map(x => toJson(x, d + 1));
    const o = {};
    v.a.forEach((x, i) => { o[i + 1] = toJson(x, d + 1); });
    for (const [k, x] of v.h) { if (typeof k !== 'string' && typeof k !== 'number') fail('Can\'t convert to JSON'); o[dec(String(k))] = toJson(x, d + 1); }
    return o;
  }
  const ofJson = v => { if (v === null || v === undefined) return undefined; if (typeof v === 'string') return enc(v); if (typeof v !== 'object') return v; if (Array.isArray(v)) return mkT(v.map(ofJson)); const t = new LuaTable(); for (const k of Object.keys(v)) t.set(enc(k), ofJson(v[k])); return t; };
  meth('HttpService', 'JSONEncode', (s, v) => enc(JSON.stringify(toJson(v, 0)))); meth('HttpService', 'JSONDecode', (s, t) => { let v; try { v = JSON.parse(dec(aS(t, 1, 'JSONDecode'))); } catch (e) { fail('Can\'t parse JSON'); } return ofJson(v); });
  meth('HttpService', 'GenerateGUID', (s, w) => { const h = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (c === 'x' ? Math.floor(Math.random() * 16) : 8 + Math.floor(Math.random() * 4)).toString(16)).toUpperCase(); return bool(w, true) ? `{${h}}` : h; });
  meth('HttpService', 'UrlEncode', (s, t) => enc(encodeURIComponent(dec(aS(t, 1, 'UrlEncode'))).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())));
  for (const k of ['GetAsync', 'PostAsync', 'RequestAsync']) meth('HttpService', k, () => fail('Http requests are not enabled in the Map Studio\'s scripts'));

  // ================================================================ properties that are another one's, under an older name or as another type
  const twin = (c, k, of, to, from) => prop(c, k, { get: o => (to ? to(o.val(of)) : o.val(of)), set: (o, v) => o.set(of, from ? from(v) : v) }), toBC = c => T.near(c.r, c.g, c.b), ofBC = b => b.b.c;
  twin('GuiObject', 'BackgroundColor', 'BackgroundColor3', toBC, ofBC); twin('GuiObject', 'BorderColor', 'BorderColor3', toBC, ofBC); twin('Camera', 'CoordinateFrame', 'CFrame');
  twin('Sound', 'MaxDistance', 'RollOffMaxDistance'); twin('Sound', 'MinDistance', 'RollOffMinDistance');
  // (GuiObject.Transparency: its background's and its text's at once, as Roblox's)
  prop('GuiObject', 'Transparency', { get: o => o.val('BackgroundTransparency'), set: (o, v) => { o.set('BackgroundTransparency', v); if (o.cls.m.TextTransparency) o.set('TextTransparency', v); } });
  /** the Font (an Enum) a FontFace is */
  const FONTS = new Map(T.ENUMS.get('Font').items.map(e => [T.fontOfEnum(e).lstr(), e]));
  const fontEnum = f => FONTS.get(f.lstr()) || en('Font', 'Unknown');
  for (const c of ['TextLabel', 'TextButton', 'TextBox']) {
    twin(c, 'TextColor', 'TextColor3', toBC, ofBC); twin(c, 'TextWrap', 'TextWrapped');
    prop(c, 'Font', { get: o => fontEnum(o.val('FontFace')), set: (o, v) => { if (v.name !== 'Unknown') o.set('FontFace', T.fontOfEnum(v)); } });
    prop(c, 'ContentText', { get: o => { const t = o.val('Text'); return o.val('RichText') ? t.replace(/<[^<>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&') : t; } });
  }
  // (where a GUI object is on the screen, and how big: the page works it out, rbx_game.js; nothing on the server)
  for (const [c, l] of [['GuiBase2d', ['AbsolutePosition', 'AbsoluteSize']], ['TextLabel', ['TextBounds']], ['TextButton', ['TextBounds']], ['TextBox', ['TextBounds']], ['ScrollingFrame', ['AbsoluteCanvasSize', 'AbsoluteWindowSize']], ['UIGridStyleLayout', ['AbsoluteContentSize']]]) for (const k of l) prop(c, k, { get: o => (o.vm.host.abs && o.vm.host.abs(o, k)) || T.v2(0, 0) });

  // ================================================================ events of their own, and between the server and the players
  /** f, a callback a script gave, called: what it gives back, once it has (whoever asked waits); its error is the asker's */
  function* ask(vm, cb, args, what) {
    const me = V.th, res = { done: false, v: null, e: null };
    const f = cb.f, go = new Thread(natY('', function* () {
      try { res.v = all(f.n !== null ? f.n(...args) : yield* f.g(...args)); } catch (e) { res.e = L.errOf(e); }
      res.done = true;
      if (res.wait) vm.wake(me, []);
      return undefined;
    }), cb.C);
    L.resume(go, []);
    if (!res.done) { res.wait = true; yield []; }
    if (res.e) { if (res.e.fatal) throw res.e; fail(res.e.value, 0); }
    return res.v;
  }
  meth('BindableEvent', 'Fire', (o, ...a) => o.fire('Event', ...copy(a)));
  methY('BindableFunction', 'Invoke', function* (o, ...a) { while (!(o.cb && o.cb.OnInvoke)) { const th = V.th; o.vm.after(0, () => o.vm.run(th, [])); yield []; } return yield* ask(o.vm, o.cb.OnInvoke, copy(a)); });
  /** what's sent by an event: a copy of each table, as Roblox makes (no functions in it, no metatable) */
  function copy(a) { const c = v => { if (!(v instanceof LuaTable)) return v; const t = new LuaTable(); t.a = v.a.map(c); if (v.h) for (const [k, x] of v.h) t.set(k, c(x)); return t; }; return a.map(c); }
  const only = (o, side, n) => { if (o.vm.side !== side) fail(`${n} can only be called from the ${side}`); if (!o.vm.net) fail(`${n} can't be used here`); return o.vm.net; };
  for (const c of ['RemoteEvent', 'UnreliableRemoteEvent']) {
    meth(c, 'FireServer', (o, ...a) => only(o, 'client', 'FireServer').up(o, a)); meth(c, 'FireAllClients', (o, ...a) => only(o, 'server', 'FireAllClients').down(null, o, a));
    meth(c, 'FireClient', (o, p, ...a) => { const n = only(o, 'server', 'FireClient'); if (!(p instanceof Inst) || p.cls.name !== 'Player') fail('FireClient: player argument must be a Player object'); n.down(p, o, a); });
  }
  methY('RemoteFunction', 'InvokeServer', function* (o, ...a) { return yield* only(o, 'client', 'InvokeServer').ask(null, o, a); });
  methY('RemoteFunction', 'InvokeClient', function* (o, p, ...a) { const n = only(o, 'server', 'InvokeClient'); if (!(p instanceof Inst) || p.cls.name !== 'Player') fail('InvokeClient: player argument must be a Player object'); return yield* n.ask(p, o, a); });

  // ---- a TextBox's typing, a prompt held by a script, what the game's own screen shows (rbx_game.js does them)
  meth('TextBox', 'CaptureFocus', o => { if (o.vm.host.focus) o.vm.host.focus(o, true); }); meth('TextBox', 'ReleaseFocus', (o, sent) => { if (o.vm.typing === o && o.vm.host.focus) o.vm.host.focus(o, false, L.truthy(sent)); }); meth('TextBox', 'IsFocused', o => o.vm.typing === o);
  meth('ProximityPrompt', 'InputHoldBegin', o => { if (o.vm.host.hold) o.vm.host.hold(o, true); }); meth('ProximityPrompt', 'InputHoldEnd', o => { if (o.vm.host.hold) o.vm.host.hold(o, false); });
  meth('SoundService', 'PlayLocalSound', (s, o) => { aInst(o, 1, 'PlayLocalSound', 'Sound'); snd(o, 'Play', true); });

  // ================================================================ a Sound, an Explosion
  /** something done to an object that isn't a property (a Sound played): here, and in every player's game if the server did it */
  function act(o, name, args) { const vm = o.vm; if (vm.host.act) vm.host.act(o, name, args || []); if (vm.net && vm.net.act) vm.net.act(o, name, args || []); }
  const snd = (o, k, on) => { const was = !!o.on; o.on = on; if (k === 'Play') { o.t0 = o.vm.time; o.at = 0; } else if (k === 'Stop') o.at = 0; else if (k === 'Pause') o.at = was ? o.vm.time - o.t0 : o.at; else o.t0 = o.vm.time - (o.at || 0); act(o, k); o.fire({ Play: 'Played', Stop: 'Stopped', Pause: 'Paused', Resume: 'Resumed' }[k], o.val('SoundId')); };
  meth('Sound', 'Play', o => snd(o, 'Play', true)); meth('Sound', 'Stop', o => snd(o, 'Stop', false)); meth('Sound', 'Pause', o => snd(o, 'Pause', false)); meth('Sound', 'Resume', o => snd(o, 'Resume', true));
  prop('Sound', 'IsPlaying', { get: o => !!o.on }); prop('Sound', 'IsPaused', { get: o => !o.on }); prop('Sound', 'IsLoaded', { get: () => true }); prop('Sound', 'TimePosition', { get: o => (o.on ? o.vm.time - o.t0 : o.at || 0), set: (o, v) => { o.at = v; o.t0 = o.vm.time - v; } }); prop('Sound', 'TimeLength', { get: o => o.len || 0 });
  prop('Sound', 'Playing', { get: o => !!o.on, set: (o, v) => { if (v !== !!o.on) snd(o, v ? 'Play' : 'Stop', v); } }); prop('Sound', 'Pitch', { get: o => o.val('PlaybackSpeed'), set: (o, v) => o.set('PlaybackSpeed', v) });
  /** an Explosion in the Workspace: who and what is in its BlastRadius is hit, once; it's gone after */
  function explode(o) {
    if (o.boom) return;
    o.boom = true;
    const vm = o.vm, p = o.val('Position'), R0 = o.val('BlastRadius'), hums = new Set();
    act(o, 'Boom', [p, R0, o.val('BlastPressure'), o.val('Visible')]);
    if (vm.side !== 'client') for (const q of [...vm.parts]) {
      const d = gap(solid(q), p);
      if (d > R0) continue;
      o.fire('Hit', q, fr(d));
      if (o.val('DestroyJointRadiusPercent') > 0 && d <= R0 * o.val('DestroyJointRadiusPercent')) { const h = q.parent && q.parent.kid('Humanoid'); if (h) hums.add(h); else if (vm.welds.size && !asm(q).some(b => b.val('Anchored'))) for (const w of [...vm.welds]) if (w.val('Part0') === q || w.val('Part1') === q) w.destroy(); }
    }
    for (const h of hums) h.set('Health', 0);
    vm.after(1, () => { if (!o.dead) o.destroy(); });
  }

  // ================================================================ a player's own: the Mouse, the keys, the camera
  meth('UserInputService', 'IsKeyDown', (o, k) => { const e = T.toEnum('KeyCode', k) || argErr(1, 'IsKeyDown', 'KeyCode', k); return o.vm.keys.has(e.name); }); meth('UserInputService', 'IsMouseButtonPressed', (o, k) => { const e = T.toEnum('UserInputType', k) || argErr(1, 'IsMouseButtonPressed', 'UserInputType', k); return o.vm.keys.has(e.name); });
  meth('UserInputService', 'GetMouseLocation', o => o.vm.pointer || T.v2(0, 0)); meth('UserInputService', 'GetMouseDelta', o => o.vm.pointerD || T.v2(0, 0)); meth('UserInputService', 'GetFocusedTextBox', o => o.vm.typing || undefined); meth('UserInputService', 'GetLastInputType', o => en('UserInputType', o.vm.lastInput || 'Keyboard'));
  const DOWN = { MouseButton1: 1, MouseButton2: 1, MouseButton3: 1 }; meth('UserInputService', 'GetMouseButtonsPressed', o => mkT([...o.vm.keys].filter(k => DOWN[k]).map(k => inputObj(o.vm, k, 'Begin', null, o.vm.pointer && v3(o.vm.pointer.x, o.vm.pointer.y - (o.vm.inset || 0), 0)))));
  meth('UserInputService', 'GetConnectedGamepads', o => mkT(o.vm.pad ? [en('UserInputType', 'Gamepad1')] : [])); meth('UserInputService', 'GetGamepadConnected', (o, n) => { const e = T.toEnum('UserInputType', n); return !!o.vm.pad && !!e && e.name === 'Gamepad1'; }); meth('UserInputService', 'IsGamepadButtonDown', (o, n, k) => { const e = T.toEnum('KeyCode', k) || argErr(2, 'IsGamepadButtonDown', 'KeyCode', k); return o.vm.keys.has(e.name); });
  // (a controller's: what it has, each as it is now)
  const PADS = ['ButtonA', 'ButtonB', 'ButtonX', 'ButtonY', 'ButtonL1', 'ButtonR1', 'ButtonL2', 'ButtonR2', 'ButtonSelect', 'ButtonStart', 'ButtonL3', 'ButtonR3', 'DPadUp', 'DPadDown', 'DPadLeft', 'DPadRight', 'Thumbstick1', 'Thumbstick2'];
  const isPad = (o, n) => { const e = T.toEnum('UserInputType', n); return !!o.vm.pad && !!e && e.name === 'Gamepad1'; };
  meth('UserInputService', 'GetGamepadState', (o, n) => mkT(isPad(o, n) ? PADS.map(k => { const on = o.vm.keys.has(k), at = o.vm.padAt && o.vm.padAt[k]; return inputObj(o.vm, 'Gamepad1', on ? 'Begin' : k[0] === 'T' && at && at.x * at.x + at.y * at.y > 0 ? 'Change' : 'End', k, at || v3(0, 0, on ? 1 : 0)); }) : []));
  meth('UserInputService', 'GetSupportedGamepadKeyCodes', (o, n) => mkT(isPad(o, n) ? PADS.map(k => en('KeyCode', k)) : [])); meth('UserInputService', 'GamepadSupports', (o, n, k) => { const e = T.toEnum('KeyCode', k) || argErr(2, 'GamepadSupports', 'KeyCode', k); return isPad(o, n) && PADS.includes(e.name); });
  meth('InputObject', 'IsModifierKeyDown', (o, k) => { const e = T.toEnum('ModifierKey', k), h = n => o.vm.keys.has('Left' + n) || o.vm.keys.has('Right' + n); return !!e && h({ Ctrl: 'Control', Meta: 'Super' }[e.name] || e.name); }); meth('UserInputService', 'GetStringForKeyCode', (o, k) => { const e = T.toEnum('KeyCode', k); return e && e.v >= 32 && e.v < 127 ? String.fromCharCode(e.v).toUpperCase() : ''; });
  meth('UserInputService', 'GetKeysPressed', o => mkT([...o.vm.keys].filter(k => T.en('KeyCode', k)).map(k => inputObj(o.vm, 'Keyboard', 'Begin', k))));
  /** a press, a move, a let-go as scripts have it (an InputObject) */
  function inputObj(vm, type, state, key, pos, delta) { const o = vm.make('InputObject'); o.p.UserInputType = en('UserInputType', type); o.p.UserInputState = en('UserInputState', state); if (key) o.p.KeyCode = en('KeyCode', key) || en('KeyCode', 'Unknown'); if (pos) o.p.Position = pos; if (delta) o.p.Delta = delta; return o; }
  /** what's bound to b (a ContextActionService action) told of an input: true if it kept it (anything but Pass) */
  function press(vm, b, o) {
    let res = null;
    vm.run(new Thread(natY('', function* () { res = one(b.f.n !== null ? b.f.n(b.name, o.val('UserInputState'), o) : yield* b.f.g(b.name, o.val('UserInputState'), o)); return undefined; }), b.C), []);
    return !(res instanceof T.EI && res.name === 'Pass');
  }
  const CA = (n, f) => meth('ContextActionService', n, f);
  const bind = (s, name, f, btn, pr, keys) => { const vm = s.vm; name = aS(name, 1, 'BindAction'); vm.binds = vm.binds.filter(b => b.name !== name); vm.binds.unshift({ name, f: aFn(f), C: V.th && V.th.C, btn: L.truthy(btn), pr, n: vm.seq++, keys: new Set(keys.map((k, i) => (k instanceof T.EI ? k.name : (T.toEnum('KeyCode', k) || argErr(i + 4, 'BindAction', 'KeyCode', k)).name))) }); vm.binds.sort((a, b) => b.pr - a.pr || b.n - a.n); if (vm.host.binds) vm.host.binds(vm.binds); };
  CA('BindAction', (s, n, f, btn, ...k) => bind(s, n, f, btn, 2000, k)); CA('BindActionAtPriority', (s, n, f, btn, pr, ...k) => bind(s, n, f, btn, aN(pr, 4, 'BindActionAtPriority'), k)); CA('UnbindAction', (s, n) => { s.vm.binds = s.vm.binds.filter(b => b.name !== n); if (s.vm.host.binds) s.vm.host.binds(s.vm.binds); }); CA('UnbindAllActions', s => { s.vm.binds = []; if (s.vm.host.binds) s.vm.host.binds([]); });
  for (const k of ['SetTitle', 'SetImage', 'SetPosition', 'SetDescription']) CA(k, (s, n, v) => { const b = s.vm.binds.find(x => x.name === n); if (b) { b[k] = v; if (s.vm.host.binds) s.vm.host.binds(s.vm.binds); } });
  /** an input told to a player's scripts: the ContextActionService's first (one that sinks it: nobody else gets it but as gameProcessed),
      then UserInputService's. used: the game (a GUI) has had it. True: a script's action took it */
  function input(vm, type, state, key, pos, delta, used) {
    const id = key || type, ev = { Begin: 'InputBegan', Change: 'InputChanged', End: 'InputEnded' }[state];
    if (state === 'Begin') vm.keys.add(id); else if (state === 'End') vm.keys.delete(id);
    if (vm.lastInput !== type) { vm.lastInput = type; vm.service('UserInputService').fire('LastInputTypeChanged', en('UserInputType', type)); }
    const o = inputObj(vm, type, state, key, pos, delta);
    let took = false;
    if (!used || state === 'End') for (const b of vm.binds.slice()) {
      if (!b.keys.has(id) && !b.keys.has(type)) continue;
      if (press(vm, b, o)) { took = true; break; }
    }
    const s = vm.service('UserInputService');
    s.fire(ev, o, !!used || took);
    if (key === 'Space' && state === 'Begin' && !used) s.fire('JumpRequest');
    if (vm.mouse) { if (type === 'MouseButton1') vm.mouse.fire(state === 'Begin' ? 'Button1Down' : 'Button1Up'); else if (type === 'MouseButton2') vm.mouse.fire(state === 'Begin' ? 'Button2Down' : 'Button2Up'); else if (type === 'MouseMovement') vm.mouse.fire('Move'); else if (type === 'MouseWheel') vm.mouse.fire(pos && pos.z > 0 ? 'WheelForward' : 'WheelBackward'); else if (type === 'Keyboard' && !used && key) vm.mouse.fire(state === 'Begin' ? 'KeyDown' : 'KeyUp', key.toLowerCase()); }
    vm.drain();
    return took;
  }
  meth('GuiService', 'GetGuiInset', o => [T.v2(0, o.vm.inset || 0), T.v2(0, 0)]); meth('GuiService', 'IsTenFootInterface', () => false); meth('StarterGui', 'SetCoreGuiEnabled', () => undefined); meth('StarterGui', 'GetCoreGuiEnabled', () => true); meth('StarterGui', 'SetCore', (o, n, v) => { n = aS(n, 1, 'SetCore'); if (o.vm.side !== 'client') fail('StarterGui:SetCore can only be called from a LocalScript'); if (o.vm.host.core) o.vm.host.core(n, v); });
  const view = o => o.val('ViewportSize'), camPt = (o, p) => { const q = o.val('CFrame').ipt(p), s = view(o), t = Math.tan(o.val('FieldOfView') / 2 / T.deg), z = -q.z; return [v3((q.x / (z * t * s.x / s.y) + 1) / 2 * s.x, (1 - q.y / (z * t)) / 2 * s.y, z), z > 0 && Math.abs(q.x) <= z * t * s.x / s.y && Math.abs(q.y) <= z * t]; };
  const camRay = (o, x, y, d) => { const s = view(o), t = Math.tan(o.val('FieldOfView') / 2 / T.deg), c = o.val('CFrame'), w = c.vec(v3((x / s.x * 2 - 1) * t * s.x / s.y, (1 - y / s.y * 2) * t, -1)).unit(); return new T.RY(c.pos().add(w.mul(d || 0)), w); };
  meth('Camera', 'WorldToViewportPoint', (o, p) => camPt(o, aV3(p, 1, 'WorldToViewportPoint'))); meth('Camera', 'WorldToScreenPoint', (o, p) => { const [a, b] = camPt(o, aV3(p, 1, 'WorldToScreenPoint')); return [v3(a.x, a.y - (o.vm.inset || 0), a.z), b]; });
  meth('Camera', 'ViewportPointToRay', (o, x, y, d) => camRay(o, aN(x, 1, 'ViewportPointToRay'), aN(y, 2, 'ViewportPointToRay'), d)); meth('Camera', 'ScreenPointToRay', (o, x, y, d) => camRay(o, aN(x, 1, 'ScreenPointToRay'), aN(y, 2, 'ScreenPointToRay') + (o.vm.inset || 0), d)); meth('Camera', 'GetRenderCFrame', o => o.val('CFrame'));
  // (the Mouse: where it points, worked out when it's asked)
  const mray = o => { const vm = o.vm, p = vm.pointer || T.v2(0, 0), cam = vm.workspace.val('CurrentCamera'); return cam ? camRay(cam, p.x, p.y) : new T.RY(T.O3, v3(0, 0, -1)); };
  const mhit = o => { const r = mray(o), f = o.p.TargetFilter; return [r, cast(o.vm, r.o, r.d.mul(2000), p => p.char !== o.vm.myChar && !(f && (p === f || p.within(f))) && p.val('Transparency') < 1)]; };
  prop('Mouse', 'Hit', { get: o => { const [r, h] = mhit(o), p = h ? h.p : r.o.add(r.d.mul(2000)); return T.facing(p, r.d); } }); prop('Mouse', 'Target', { get: o => { const h = mhit(o)[1]; return h ? h.i : undefined; } }); prop('Mouse', 'UnitRay', { get: mray }); prop('Mouse', 'Origin', { get: o => { const r = mray(o); return T.facing(r.o, r.d); } });
  prop('Mouse', 'X', { get: o => Math.trunc((o.vm.pointer || { x: 0 }).x) }); prop('Mouse', 'Y', { get: o => Math.trunc((o.vm.pointer || { y: 0 }).y - (o.vm.inset || 0)) }); prop('Mouse', 'ViewSizeX', { get: o => { const c = o.vm.workspace.val('CurrentCamera'); return c ? Math.trunc(view(c).x) : 0; } }); prop('Mouse', 'ViewSizeY', { get: o => { const c = o.vm.workspace.val('CurrentCamera'); return c ? Math.trunc(view(c).y) : 0; } });
  // ---- Lighting's clock
  const clock = o => { const h = ((o.val('ClockTime') % 24) + 24) % 24, s = Math.round(h * 3600), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  prop('Lighting', 'TimeOfDay', { get: clock, set: (o, v) => { const m = /^(\d+)(?::(\d+))?(?::(\d+))?$/.exec(v); if (!m) fail('Unable to assign property TimeOfDay'); o.set('ClockTime', fr((+m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600) % 24)); } });
  meth('Lighting', 'GetMinutesAfterMidnight', o => o.val('ClockTime') * 60); meth('Lighting', 'SetMinutesAfterMidnight', (o, n) => o.set('ClockTime', fr(((aN(n, 1, 'SetMinutesAfterMidnight') / 60) % 24 + 24) % 24)));

  // ================================================================ what each world keeps of its own
  VM.setup.push(vm => {
    vm.parts = new Set(); vm.welds = new Set(); vm.weldAt = null; vm.turning = new Set(); vm.jolted = new Set(); vm.touchy = new Set(); vm.tweens = new Set(); vm.keys = new Set(); vm.binds = []; vm.run_ = vm.service('RunService');
    vm.onListen = (o, k, s) => {
      if ((k === 'Touched' || k === 'TouchEnded') && o.is('BasePart')) s.heard = () => { if (o.heard('Touched') || o.heard('TouchEnded')) vm.touchy.add(o); else vm.touchy.delete(o); };
      // (what came before anybody listened: now: rbx_net.js)
      else if ((k === 'OnClientEvent' || k === 'OnServerEvent') && o.is('BaseRemoteEvent')) s.heard = n => { const l = o.late; if (!n || !l) return; o.late = null; for (const [, a] of l) s.fire(...a); };
    };
    const JSET = new Set(['C0', 'C1', 'Transform', 'Part0', 'Part1', 'Enabled']);
    vm.hooks.push({
      set: (o, k) => {
        // (one of a body's own things isn't as it was made: rbx_net.js tells the players' games)
        if (o.std && !vm.building && !(o.char && k === 'CFrame')) (o.touched || (o.touched = new Set())).add(k);
        if (k === 'DesiredAngle' || k === 'MaxVelocity') { if (o.is('Motor')) vm.turning.add(o); } else if (JSET.has(k) && isJoint(o)) { if (k[0] === 'P' || k === 'Enabled') vm.weldAt = null; joined(o); }
      },
      top: (o, was, now) => {
        const ws = vm.workspace;
        if (o.is('BasePart')) { if (now === ws) vm.parts.add(o); else if (was === ws) { vm.parts.delete(o); vm.touchy.delete(o); } vm.weldAt = null; }
        // (told once all that's come with it is there: its parts too)
        else if (isJoint(o)) { if (now === ws && !inBody(o)) hold(o); else if (vm.welds.delete(o)) vm.weldAt = null; if (now === ws && !vm.building && !o.std) vm.defer(() => { if (!o.dead) joined(o); }); }
        else if (o.cls.name === 'Explosion' && now === ws) vm.defer(() => explode(o));
      },
      // (one of a body's own parts or joints, taken out or put in)
      par: (o, was) => {
        if (vm.building) return;
        if (o.std || isJoint(o)) for (const p of [was, o.parent]) { const m = p && bodyOf(p); if (m) jolt(m); }
        // (one of its parts with nobody round it any more: a part like any other)
        if (o.char && o.parent !== o.char) { o.char = null; vm.weldAt = null; for (const w of o.kids) if (isJoint(w) && w.top === vm.workspace) vm.welds.add(w); if (vm.host.loosed) vm.host.loosed(o); }
        if (o.cls.name === 'BodyColors' && o.parent && o.parent.body && vm.side !== 'client') skins(o);
      }
    });
    vm.steps.push(dt => { if (vm.side !== 'client') for (const t of [...vm.tweens]) if (tween(vm, t, dt)) vm.tweens.delete(t); if (vm.turning.size) motors(vm, dt); if (vm.jolted.size) settleAll(vm); touches(vm); });
    vm.onRender = dt => { for (const t of [...vm.tweens]) if (tween(vm, t, dt)) vm.tweens.delete(t); for (const b of (vm.bound || []).slice()) vm.run(new Thread(b.f, b.C), [dt]); };
  });

  return { told, way, cfOf, szOf, shapeOf, asm, isJoint, inBody, joint, joined, jolt, settle, settleAll, headOn, bodyOf, place, moveTo, pivot, pivotTo, bounds, partsIn, solid, meet, gap, ray, cast, over, filter, touches, hurt, act, ask, copy, input, inputObj, press, explode, attBase, attW, volume, mass, toJson, ofJson };
})(typeof Luau !== 'undefined' ? Luau : require('./luau.js'), typeof RbxT !== 'undefined' ? RbxT : require('./rbx_types.js'), typeof Rbx !== 'undefined' ? Rbx : require('./rbx.js'));
if (typeof module !== 'undefined') module.exports = RbxLib;
