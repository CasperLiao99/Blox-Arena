/* =====================================================================
   world.js — renderer, sky, lights, map builder (merged geometry),
   colliders, raycasts and the character collision step.
   ===================================================================== */
'use strict';

// ratio: the most screen pixels per page pixel; px: and at most this many pixels in all, so a sharp
// screen (2x: 4K at 200%) draws sharp on Medium too, not stretched from half (2026-12-14), without
// four times the work; env: the sky's light on characters and weapons (World.makeEnv)
const QUALITY = {
  low:    { ratio: 0.75, px: 0,     shadows: false, shadowSize: 512,  shadowR: 40, aa: false, far: 160, env: false, flashLight: false },
  medium: { ratio: 2,    px: 3.7e6, shadows: true,  shadowSize: 4096, shadowR: 72, aa: true,  far: 220, env: true, flashLight: true },
  high:   { ratio: 2,    px: 8.4e6, shadows: true,  shadowSize: 4096, shadowR: 96, aa: true,  far: 260, env: true, flashLight: true }
};

/* soft effects (World.depthPass): softFade(z, w): how much of a fragment at view depth z (along the view, positive)
   of something w across shows: none where the map behind it is right at it, all from softD behind: w * softD.x,
   kept from softD.y to softD.z (World.initSoft). Not more: a puff is drawn flat, at its middle's depth, so a whole
   one close in front of a wall thinned with it (a fireball a couple of studs off a wall was gone, 2026-12-14) */
const SOFT_GLSL = `
uniform sampler2D tDepth; uniform vec2 softRes; uniform vec2 softCam; uniform float softOn; uniform vec3 softD;
float softFade(float z, float w) {
  if (softOn < 0.5) return 1.0;
  float d = texture2D(tDepth, gl_FragCoord.xy / softRes).x;
  float mz = softCam.x * softCam.y / (softCam.y - (softCam.y - softCam.x) * d);
  float k = clamp((mz - z) / clamp(w * softD.x, softD.y, softD.z), 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}`;
/** an effect's sprite material (THREE.SpriteMaterial) made soft (above): its size from its scale */
function softSprite(mat) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, World.soft.u);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vSZ; varying float vSW;\nvoid main() {')
      .replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\nvSZ = -mvPosition.z; vSW = length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z));');
    sh.fragmentShader = SOFT_GLSL + '\nvarying float vSZ; varying float vSW;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.a *= softFade(vSZ, vSW);');
  };
  mat.customProgramCacheKey = () => 'softSprite';
  return mat;
}

/* A part's own properties (their ask, 2026-12-17: "add more properties like Transparency", "make parts shapes the same as
   roblox studio's shapes"): its 13th entry, an object, left out while it has none of them:
     s: its shape, 'ball' (Roblox's Ball), 'cyl' (Cylinder: lying along its own x, as wide as the smaller of its other two
        sizes) or 'cw' (CornerWedge). A Block has none; a Wedge is the old ramp entry (10th: the side it rises toward).
     t: Transparency, 0 to 1 (1: not drawn, still solid if it collides). r: Reflectance, 0 to 1 (the sky in it).
     cs: 0, casts no shadow (Roblox's CastShadow off). l: 1, Locked (the Map Studio won't select it in the 3D view).
   With it there, the 11th (name) and 12th (orientation) entries are '' and 0 when it has neither. */
function partProps(b) { const p = b && b[12]; return p && typeof p === 'object' ? p : null; }
/** a Camera (the Map Studio's: a part whose ClassName is that; view3d.js). One named ThumbnailCamera takes the map's picture, as
    Roblox's (before 2026-12-22 that was a ClassName of its own) */
const isCam = b => !!(b && b[12] && typeof b[12] === 'object' && (b[12].cn === 'Camera' || b[12].cn === 'ThumbnailCamera'));
const isThumbCam = b => isCam(b) && (b[12].cn === 'ThumbnailCamera' || b[10] === 'ThumbnailCamera');
function partShape(b) { const p = partProps(b); return p && (p.s === 'ball' || p.s === 'cyl' || p.s === 'cw') ? p.s : null; }
/** how see-through a part is: its Transparency; the old maps' glass (made before there was one, see-through by itself) 0.62 */
function partTr(b, pr) {
  const p = pr !== undefined ? pr : partProps(b);
  return p && typeof p.t === 'number' ? clamp(p.t, 0, 1) : b[7] === 'glass' ? 0.62 : 0;
}
/** a Neon part collides as its Can collide says; the old maps' lights (no 13th entry) never did, nor do they now */
function partSolid(b, pr) {
  if (b[8] === false) return false;
  return !((b[7] === 'neon' || b[7] === 'ceilLight') && !pr);
}
const PART_ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/* A part at any angle (the Map Studio's, their answer 2026-12-17: "any angle", which meant redoing the map's drawing and
   collisions). Its Orientation is Roblox's: [x, y, z] in degrees, turned round y, then x, then z, kept as the part's 12th
   entry (the 11th is its name). One turned only in quarter turns is still the plain box (or upright ramp) it comes to
   (World.axisPart), so the maps' boxes collide exactly as they always have; only a part really at an angle is an angled
   one (World.addObb): solid inside its own turned box or wedge. */
const PART_D2R = Math.PI / 180;
/** a part's Orientation as its rotation: 9 numbers row by row (each column one of its own axes in the world); null: none */
function partRot(o) {
  if (!Array.isArray(o) || (!o[0] && !o[1] && !o[2])) return null;
  const a = o[0] * PART_D2R, b = o[1] * PART_D2R, c = o[2] * PART_D2R;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cb * cc + sb * sa * sc, sb * sa * cc - cb * sc, ca * sb,
    ca * sc, ca * cc, -sa,
    cb * sa * sc - sb * cc, sb * sc + cb * sa * cc, ca * cb];
}
/** an angled part's top is stood on up to 60 degrees (its face's normal at least this far up); steeper is a wall: it
    pushes you off sideways, and you slide down it (the ramps of the old maps can be any steepness, as before) */
const OBB_WALK = 0.5;
/** where an angled part's top is looked for under a footprint when it isn't under its middle: the corners, the sides' middles */
const OBB_FOOT = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];

/* a Ball's six sides (World.shapeFaces): [the face a Decal has there (instances.js INST_FACES), out, across, up, where its
   picture starts (quarters of the way round: across, up)]. The four round its middle one after the other, its top and its
   bottom on from its front */
const BALL_SIDES = [
  ['F', [0, 0, -1], [-1, 0, 0], [0, 1, 0], 0, 0], ['L', [-1, 0, 0], [0, 0, 1], [0, 1, 0], 1, 0], ['B', [0, 0, 1], [1, 0, 0], [0, 1, 0], 2, 0], ['R', [1, 0, 0], [0, 0, -1], [0, 1, 0], 3, 0],
  ['T', [0, 1, 0], [-1, 0, 0], [0, 0, 1], 0, 1], ['U', [0, -1, 0], [-1, 0, 0], [0, 0, -1], 0, -1]
];

const World = {
  renderer: null, scene: null, camera: null, vmScene: null, vmCamera: null,
  sun: null, hemi: null, vmSun: null, mapGroup: null, sky: null, ground: null,
  colliders: [], grid: new Map(), cell: 8, stamp: 1,
  skins: [], skinGrid: new Map(),             // drawn boxes nothing collides with (addSkin): for where a shot's mark lies
  def: null, bounds: { x: 40, z: 40 },
  sunDir: new THREE.Vector3(0.55, 0.78, 0.32).normalize(),

  init() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    const canvas = $('game-canvas');
    // Low Latency Mode (Settings, 2026-12-10, after their "without any bit of delay"): the browser
    // puts each frame on screen as soon as it's drawn instead of through its compositor (Chrome's
    // "desynchronized" canvas). Only when the context is made: switching it takes a reload
    let context;
    if (Settings.data.lowLatency) {
      const a = { alpha: false, depth: true, stencil: false, antialias: q.aa, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', desynchronized: true };
      try { context = canvas.getContext('webgl2', a) || canvas.getContext('webgl', a) || undefined; } catch (e) { context = undefined; }
    }
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: q.aa, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // under 1: lit white walls stay off pure white (ACES scales by exposure / 0.6), closer to Roblox
    this.renderer.toneMappingExposure = 0.68;
    this.renderer.autoClear = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(Settings.data.fov, innerWidth / innerHeight, 0.05, q.far);
    this.scene.add(this.camera);
    // the light: the sun (the moon at night) with its shadows; the ambient, the map's own lights and the sky are lighting.js's
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2);
    this.scene.add(this.sun, this.sun.target);
    // first-person arms render in their own scene (no wall clipping, own FOV) with the same
    // light, their own shadows, and the world's shadow when you stand in it
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.02, 10);
    this.vmSun = new THREE.DirectionalLight(0xfff0d8, 2);
    this.vmSun.shadow.mapSize.set(1024, 1024);
    const vc = this.vmSun.shadow.camera;
    vc.left = -1.6; vc.right = 1.6; vc.top = 1.6; vc.bottom = -1.6; vc.near = 1; vc.far = 12;
    this.vmSun.shadow.bias = -0.0004;
    this.vmSun.shadow.normalBias = 0.012;
    this.vmSun.shadow.radius = 2;
    this.vmScene.add(this.vmSun, this.vmSun.target);
    this.vmLit = 1; this.vmLitT = 0;
    this.initSoft();
    this.envTex = this.makeEnv();
    this.grainTex = this.makeGrainTexture();
    this.tileTex = this.makePanelTexture();
    this.resScale = 1; this.ftAvg = 1 / 60; this.resT = 0;
    // the maps' materials (matlib.js), made the first time a map uses each: matFor. Low quality: flat-lit ones, no bumps
    this.matBase = new Map(); this.matCache = new Map();
    this.lowMats = Settings.data.quality === 'low';
    this.envCube = this.makeEnvCube();
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    this.resize();
  },

  pixelRatio() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    let r = Math.min(devicePixelRatio || 1, q.ratio);
    if (q.px) r = Math.min(r, Math.max(1, Math.sqrt(q.px / Math.max(1, View.w * View.h))));
    return r * (Settings.data.dynRes ? this.resScale : 1);
  },
  /** dynamic resolution: when most frames over a stretch miss the screen's refresh, render fewer
      pixels. A lone hitch (garbage collection, a shader compiling) never counts. Every change is
      itself a hitch, and the old version went down and up over and over (it also judged frame
      times that VSync holds at the refresh, so once down it never came back up). Now it goes up
      only after a smooth stretch, and waits twice as long each time going up didn't hold. */
  adaptResolution(dt) {
    if (!Settings.data.dynRes || document.hidden) return;
    const cap = Loop.cap();
    const want = 1 / (cap > 0 ? Math.min(cap, Loop.hz) : Loop.hz);   // the frame time aimed at
    this.resClock = (this.resClock || 0) + dt;
    this.resN = (this.resN || 0) + 1;
    if (dt > want * 1.45) this.resSlow = (this.resSlow || 0) + 1;
    this.resT += dt;
    if (this.resT < 1.5) return;
    const share = (this.resSlow || 0) / this.resN;
    this.resT = 0; this.resN = 0; this.resSlow = 0;
    this.upWait = this.upWait || 6;
    let s = this.resScale;
    if (share > 0.5) {
      this.smoothT = 0;
      if (s > 0.55) {
        s = Math.max(0.55, s - 0.1);
        if (this.resClock - (this.upAt || -99) < 10) this.upWait = Math.min(120, this.upWait * 2);
      }
    } else if (share < 0.04) {
      this.smoothT = (this.smoothT || 0) + 1.5;
      if (s < 1 && this.smoothT >= this.upWait) { s = Math.min(1, s + 0.05); this.upAt = this.resClock; this.smoothT = 0; }
    } else this.smoothT = 0;
    if (s !== this.resScale) {
      this.resScale = s;
      this.renderer.setPixelRatio(this.pixelRatio());
      this.renderer.setSize(View.w, View.h, false);
    }
  },
  /** compile every shader up front so the first grenade / gib / muzzle flash doesn't hitch */
  prewarm() {
    try {
      const hidden = [];
      if (FX.group) FX.group.traverse(o => { if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; } });
      this.renderer.compile(this.scene, this.camera);
      for (const o of hidden) o.visible = false;
      this.renderer.compile(this.vmScene, this.vmCamera);
    } catch (e) { /* not fatal */ }
  },

  /** a muzzle flash lights what's round it (FX.light, VM.light): not on Low quality */
  flashLights() { return !!(QUALITY[Settings.data.quality] || QUALITY.medium).flashLight; },
  applyQuality() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    if (FX.light) FX.light.visible = !!q.flashLight;
    if (VM.light) VM.light.visible = !!q.flashLight;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    this.vmSun.castShadow = q.shadows;
    if (q.shadows) {
      const s = this.sun.shadow;
      if (s.map) { s.map.dispose(); s.map = null; }
      s.mapSize.set(q.shadowSize, q.shadowSize);
      const r = this.shadowR = q.shadowR;
      s.camera.left = -r; s.camera.right = r; s.camera.top = r; s.camera.bottom = -r;
      s.camera.near = 1; s.camera.far = 80 + r * 3;
      // the depth offset: a hundredth of a stud, whatever the box's depth. It was 0.0005 of the box's whole
      // depth, about 0.15 studs, so the ground that near a wall's foot came out lit inside the wall's
      // shadow: a bright, stepped strip along the foot of every wall (their screenshot, 2026-12-14: "fix the
      // lighting"). What keeps lit faces from shading themselves is lighting.js's normalBias (shade)
      s.bias = -0.01 / (s.camera.far - s.camera.near);
      s.camera.updateProjectionMatrix();
    }
    this.camera.far = q.far;
    this.camera.updateProjectionMatrix();
    if (Lighting.def) Lighting.apply();           // (its shadow picture's size, how far it draws: the quality's too)
    this.scene.environment = this.vmScene.environment = q.env ? this.envTex : null;
    // (the map's materials: shiny and bumpy, or flat-lit on Low; the map's meshes take the new ones)
    const low = Settings.data.quality === 'low';
    if (low !== this.lowMats) {
      this.lowMats = low; this.matBase.clear(); this.matCache.clear();
      if (this.mapGroup) this.mapGroup.traverse(o => { if (o.isMesh && o.userData.look) o.material = this.matFor(o.userData.kind, o.userData.look.t, o.userData.look.r); });
    }
    // materials must recompile when shadows toggle
    this.scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); } });
    this.resize();
  },

  resize() {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(this.pixelRatio());          // (its pixel budget depends on the window's size)
    this.renderer.setSize(View.w, View.h, false);          // (its place on the page: index.html #game-canvas)
    this.camera.aspect = this.vmCamera.aspect = View.w / View.h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.updateProjectionMatrix();
  },

  /** the sky's light on the shiny things, characters and weapons (their MeshStandardMaterials; the map's
      own materials don't take it): a soft blue sky over a pale horizon, a dim ground and the sun,
      blurred into a PMREM. Kept dim: the hemisphere and the sun still do most of the lighting, this
      adds the soft sheen and the reflections that make them look solid (2026-12-14, their ask: more
      high quality, not like a sloppy website game) */
  makeEnv() {
    try {
      const pm = new THREE.PMREMGenerator(this.renderer), sc = new THREE.Scene();
      const g = new THREE.SphereGeometry(10, 32, 16), pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
      const lin = (h, k) => new THREE.Color(h).convertSRGBToLinear().multiplyScalar(k);
      const top = lin(0x86b0e8, 0.55), hor = lin(0xdde6f0, 0.6), gnd = lin(0x77746c, 0.35), c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const y = pos.getY(i) / 10;
        if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 4));
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4) }));
      sun.position.copy(this.sunDir).multiplyScalar(8);
      sc.add(sun);
      const rt = pm.fromScene(sc, 0.03);
      pm.dispose(); g.dispose();
      return rt.texture;
    } catch (e) { return null; }       // (an old GPU without float targets: no sheen)
  },

  /** the sky the map's shiny materials show (their Reflectance, a metal's sheen, glass): the sky as it's drawn (lighting.js) over
      the map's ground, as a cube (MeshPhongMaterial's envMap takes no PMREM). Painted again when the sky changes: paintEnv */
  makeEnvCube() {
    try {
      const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.envRig = { sc: new THREE.Scene(), rt, cam: new THREE.CubeCamera(0.1, 40, rt) };
      return rt.texture;
    } catch (e) { return null; }
  },
  paintEnv() {
    const E = this.envRig, S = Lighting.sky;
    if (!E || !S) return;
    if (!E.sky) { E.sky = new THREE.Mesh(S.geometry, Lighting.skyMat); E.sky.frustumCulled = false; E.sc.add(E.sky); }
    const u = Lighting.skyU, ex = u.uExp.value, g = u.uGround.value.clone(), r = this.renderer, oe = r.outputEncoding;
    u.uLin.value = 1; u.uExp.value = 1; u.uGround.value.set(((this.def && this.def.theme) || {}).ground || '#7c7a72').convertSRGBToLinear().multiplyScalar(0.05 + 0.4 * Lighting.day);
    r.outputEncoding = THREE.LinearEncoding;
    try { E.cam.update(r, E.sc); } catch (e) { /* (not fatal: no sky in them) */ }
    r.outputEncoding = oe;
    u.uLin.value = 0; u.uExp.value = ex; u.uGround.value.copy(g);
    r.setRenderTarget(null);
  },

  /** a material for the map (matlib.js): kind's own (baseMat), see-through t (0-1), reflecting r (0-1). One each, kept */
  matFor(kind, t, r) {
    const key = kind + '|' + (t || 0) + '|' + (r || 0);
    let m = this.matCache.get(key);
    if (m) return m;
    const base = this.baseMat(kind);
    m = base;
    if (t > 0 || r > 0) {
      m = base.clone();
      if (base.onBeforeCompile && base._vcEm) { m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; m._vcEm = true; }
      if (r > 0 && m.isMeshPhongMaterial && this.envCube) {
        // (Roblox's Reflectance: the sky in it, as a mirror at 1)
        m.envMap = this.envCube; m.combine = THREE.MixOperation; m.reflectivity = Math.max(m.reflectivity || 0, r);
        m.shininess += (220 - m.shininess) * r; m.specular = m.specular.clone().lerp(new THREE.Color(1, 1, 1), r * 0.6);
      }
      if (t > 0) { m.transparent = true; m.opacity = Math.max(0, 1 - t) * (base.opacity || 1); m.depthWrite = false; }
    }
    this.matCache.set(key, m);
    return m;
  },
  baseMat(kind) {
    let m = this.matBase.get(kind);
    if (m) return m;
    const d = MatLib.def(kind), black = new THREE.Color(0, 0, 0);
    if (kind === 'neon' || kind === 'ceilLight') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    else if (kind === 'field') {
      // Force Field: its net glowing, added on to what's behind it, drifting (updateSun)
      const T = MatLib.tex('field');
      m = new THREE.MeshBasicMaterial({ vertexColors: true, map: T && T.map, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    } else {
      const T = kind === 'stud' ? { map: this.grainTex } : kind === 'smooth' || kind === 'ceil' ? {} : MatLib.tex(kind) || {};
      const em = T.emis ? new THREE.Color(1, 1, 1) : black;
      if (this.lowMats) m = new THREE.MeshLambertMaterial({ vertexColors: true, map: T.map || null, emissive: em, emissiveMap: T.emis || null });
      else {
        m = new THREE.MeshPhongMaterial({ vertexColors: true, map: T.map || null, normalMap: T.normal || null, specularMap: T.spec || null,
          specular: new THREE.Color().setScalar(d.sp || 0), shininess: d.sh || 20, emissive: em, emissiveMap: T.emis || null });
        if (d.rf && this.envCube) { m.envMap = this.envCube; m.combine = THREE.MixOperation; m.reflectivity = d.rf; }
      }
      if (T.emis) {
        // (cracked lava: its cracks glow in the part's own colour)
        m._vcEm = true;
        m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor * 1.6;'); };
        m.customProgramCacheKey = () => 'vcEm';
      }
    }
    // (into the shadow picture by the sides toward the sun: by the far ones, three.js's own way, a wall's top right under a slab came
    // out lit, a jagged bright line all along it (their report, 2026-12-22: "the weird light line"))
    m.shadowSide = THREE.FrontSide;
    this.matBase.set(kind, m);
    return m;
  },
  /** a material's picture for the Map Studio's picker: a lit ball of it in colour col (a data URL; made once each) */
  matPic(kind, col) {
    const key = kind + col;
    this.picCache = this.picCache || new Map();
    if (this.picCache.has(key)) return this.picCache.get(key);
    const S = 112, r = this.renderer;
    if (!this.picRig) {
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      const sun = new THREE.DirectionalLight(0xfff2de, 2.0); sun.position.set(-1.3, 2, 2.4);
      scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x6a6460, 0.7), sun);
      const rt = new THREE.WebGLRenderTarget(S, S);
      rt.texture.encoding = THREE.sRGBEncoding;
      const cv = document.createElement('canvas'); cv.width = cv.height = S;
      this.picRig = { scene, cam, rt, cv, buf: new Uint8Array(S * S * 4) };
    }
    const P = this.picRig, u = MatLib.uv(kind) || 0.25, D = clamp(1.25 / u, 2.4, 9.6);
    const meshes = this.meshesFor([[0, 0, 0, D, D, D, col, kind, true, 0, '', 0, { s: 'ball' }]], false);
    for (const m of meshes) P.scene.add(m);
    P.cam.position.set(0, 0, D * 2.05); P.cam.lookAt(0, 0, 0);
    const old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    let url = '';
    try {
      r.setRenderTarget(P.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(P.scene, P.cam);
      r.readRenderTargetPixels(P.rt, 0, 0, S, S, P.buf);
      const x = P.cv.getContext('2d'), im = x.createImageData(S, S);
      for (let y = 0; y < S; y++) im.data.set(P.buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);     // (upside down in the GPU's rows)
      x.putImageData(im, 0, 0);
      url = P.cv.toDataURL();
    } catch (e) { url = ''; }
    r.setRenderTarget(old); r.setClearColor(cc, ca);
    for (const m of meshes) { P.scene.remove(m); m.geometry.dispose(); }
    this.picCache.set(key, url);
    return url;
  },

  /** the tops of 'stud' boxes and the baseplate: a fine grain, no studs any more (their ask,
      2026-12-08: "remove the lego dots on the map") */
  makeGrainTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#f6f6f6';
    g.fillRect(0, 0, 64, 64);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(20,30,50,0.06)' : 'rgba(255,255,255,0.8)';
      g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  },

  /** Big panels for walls and floors (they called the old small white tiles "toilet tiles",
      2026-12-07): 2 x 2 panels per texture, each 4 units (8 studs) wide in its own slight shade,
      with a soft bevel, a thin groove, a small bolt in each corner and a faint grain. One texture
      covers 8 units (buildGeometry's 0.125). */
  makePanelTexture() {
    const S = 512, P = S / 2;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const shades = [255, 246, 250, 242];
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * P, y = (i >> 1) * P, s = shades[i];
      g.fillStyle = `rgb(${s},${s},${s + 1 > 255 ? 255 : s + 1})`; g.fillRect(x, y, P, P);
      const gr = g.createLinearGradient(0, y, 0, y + P);
      gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.04)');
      g.fillStyle = gr; g.fillRect(x, y, P, P);
    }
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(20,30,50,0.035)' : 'rgba(255,255,255,0.06)';
      g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * P, y = (i >> 1) * P;
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + 3, y + 3, P - 6, 3); g.fillRect(x + 3, y + 3, 3, P - 6);
      g.fillStyle = 'rgba(30,40,60,0.09)'; g.fillRect(x + 3, y + P - 8, P - 6, 5); g.fillRect(x + P - 8, y + 3, 5, P - 6);
      g.fillStyle = 'rgba(30,40,60,0.32)'; g.fillRect(x, y, P, 2); g.fillRect(x, y, 2, P);
      g.fillStyle = 'rgba(30,40,60,0.14)'; g.fillRect(x, y + P - 1, P, 1); g.fillRect(x + P - 1, y, 1, P);
      for (const [bx, by] of [[16, 16], [P - 16, 16], [16, P - 16], [P - 16, P - 16]]) {
        g.beginPath(); g.arc(x + bx, y + by, 4, 0, Math.PI * 2); g.fillStyle = 'rgba(30,40,60,0.16)'; g.fill();
        g.beginPath(); g.arc(x + bx - 1, y + by - 1, 2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  },

  // ------------------------------------------------------------------ maps
  clearMap() {
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.mapGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
    this.mapGroup = new THREE.Group();
    this.scene.add(this.mapGroup);
    this.colliders = [];
    this.grid.clear();
    this.skins = [];
    this.skinGrid.clear();
    this.boxMeshes = [];
    if (typeof Physics !== 'undefined') Physics.clear();
    if (typeof Live !== 'undefined') Live.clear();
  },
  dyn: [],              // the colliders of the parts that fall (physics.js): in every query's answer
  idOf: null,           // each of the map's parts -> its id, if it came with them (setBoxes)

  /** def: {boxes:[[x,y,z,sx,sy,sz,color,kind,collide]], sky, ground, size, ...} */
  load(def) {
    RbxGame.stop();             // (the last one's scripts: rbx_game.js)
    this.clearMap();
    this.def = def;
    Rules.set(def.start);       // (its walk, jump and pull: core.js)
    // (a built-in map keeps you in by its size; one from the Map Studio has no edge but the walls its makers put up:
    // their ask, 2026-12-17, def.open)
    this.bounds = def.open ? null : { x: def.size[0] / 2, z: def.size[1] / 2 };
    const th = def.theme || {};
    Lighting.set(def);          // (its light: the sun, the ambient, the sky, the fog: lighting.js)
    // baseplate
    // (an open one's ground goes on for ever: past where the camera draws, kept under it: updateSun)
    const gsize = def.open ? 5400 : Math.max(def.size[0], def.size[1]) + 260;
    const ggeo = new THREE.PlaneGeometry(gsize, gsize);
    ggeo.rotateX(-Math.PI / 2);
    const uv = ggeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * gsize, uv.getY(i) * gsize);
    const gtex = this.grainTex.clone();
    gtex.needsUpdate = true;
    // (pushed back in depth: the maps' floors lie only 0.03-0.05 over it, which flickered far off)
    const ground = new THREE.Mesh(ggeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(th.ground || '#7cb368'), map: gtex,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
    ground.receiveShadow = true;
    this.mapGroup.add(ground);
    this.ground = ground;
    ground.userData.follow = !!def.open;
    this.setBoxes(def.boxes, !!th.roofShadow, def.ids, def.loose);
    if (typeof Inst !== 'undefined') Inst.setScreen(def.ui, true);      // (its ScreenGuis, the Map Studio's StarterGui: instances.js)
    if (def.extras) def.extras(this.mapGroup);
    this.softTag(this.mapGroup);
    RbxGame.loaded(def);        // (its scripts start with the next frame)
  },

  /** the map you're in, its parts changed round you (a lobby published while you're in it: mapstore.js placeChanged):
      its parts and its light; what the place put up itself (the lobby's queue screens) stays */
  swapBoxes(def) {
    RbxGame.stop();
    this.def = def;
    Rules.set(def.start);
    Lighting.set(def);
    if (this.ground) this.ground.material.color.set((def.theme || {}).ground || '#7cb368');
    this.bounds = def.open ? null : { x: def.size[0] / 2, z: def.size[1] / 2 };
    this.setBoxes(def.boxes, !!(def.theme || {}).roofShadow, def.ids, def.loose);
    RbxGame.loaded(def);
  },
  /** the map's boxes (and ramps: a 10th entry, the side they rise toward): their colliders and merged meshes, built
      again. load's, and the Map Studio's after every change (studio.js): the sky, the ground and the rest stay. ids: each
      one's id, if the map has something that goes by them (a weld's Part0 and Part1: welds.js). loose: its Attachments
      that are in no part (instances.js instLoose) */
  setBoxes(boxes, roofShadow, ids, loose) {
    for (const m of this.boxMeshes || []) { this.mapGroup.remove(m); m.geometry.dispose(); }
    this.colliders = []; this.grid.clear(); this.skins = []; this.skinGrid.clear();
    if (typeof Physics !== 'undefined') Physics.clear();
    if (typeof Live !== 'undefined') Live.clear();          // (what the map's scripts had changed: liveparts.js)
    const idOf = this.idOf = ids && ids.length === boxes.length ? new Map(boxes.map((b, i) => [b, ids[i]])) : null;
    const free = Array.isArray(loose) && loose.length ? loose.map(l => ({ b: l.b, rig: l.rig, of: l.of, limb: l.limb, on: boxes[l.on] || null, own: l.own ? l.own.map(i => boxes[i]).filter(Boolean) : null })) : null;
    // (a Camera: the Map Studio's alone (where the map's picture is taken from: ui.js makeMapThumb), never in the game)
    if (!(typeof Studio !== 'undefined' && Studio.on && !Studio.testing) && boxes.some(isCam)) { const on = boxes.map(b => !isCam(b)); if (ids) ids = ids.filter((x, i) => on[i]); boxes = boxes.filter((b, i) => on[i]); }
    let list = this.prepParts(boxes);
    // (a part that isn't Anchored (their ask, 2026-12-21): a body of its own that falls, physics.js. Not while the Map
    // Studio's editing the map: there, everything stays where it's put. Those welded together (their ask, 2026-12-22): one
    // thing; one of them Anchored: all of them stay)
    const still = typeof Studio !== 'undefined' && Studio.on && !Studio.testing, sets = still ? null : Welds.sets(boxes, idOf), of = b => (sets && sets.get(b.src || b)) || null;
    const falls = [];
    let dyn = null;
    if (!still && typeof Physics !== 'undefined') {
      const as = [];
      for (const b of list) {
        if (!b.pr || b.pr.a !== 0 || (of(b) && of(b).anchored)) continue;
        const S = of(b);
        if (S && S.dyn) S.dyn.push(b); else { const g = [b]; if (S) S.dyn = g; as.push(g); }
      }
      let n = 0;
      for (const g of as) if (n + g.length <= PHYS_MAX) { n += g.length; falls.push(g); }
      if (n) { dyn = [].concat(...falls); const ds = new Set(dyn); list = list.filter(b => !ds.has(b)); }
    }
    for (const b of list) {
      const [x, y, z, sx, sy, sz, , , collide, shape] = b;
      const solid = partSolid(b, b.pr || null);
      // (at an angle, or a ball, a cylinder, a corner wedge: its own shape, no shot-mark skin)
      let c = null;
      if (b.rm) { if (solid) c = this.addObb(x, y, z, sx, sy, sz, b.rm, shape, b.sh); }
      else if (solid) c = this.addCollider(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2, null, shape);
      else if (collide === false && !shape && sy <= 0.2 && partTr(b, b.pr || null) < 1) c = this.addSkin(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2);
      if (c) c.src = b.src || b;          // (whose it is: a script that changes the part takes it out, dropCollider)
    }
    this.boxList = list;
    this.boxMeshes = this.meshesFor(list, roofShadow, true);
    for (const m of this.boxMeshes) this.mapGroup.add(m);
    for (const g of falls) Physics.join(g, this.mapGroup);
    Lighting.clearLights();
    Lighting.changed(list);
    // (what's in the parts: SurfaceGuis, BillboardGuis, ProximityPrompts, lights: instances.js; a falling part's go with it)
    if (typeof Inst !== 'undefined') Inst.build(boxes, this.mapGroup, dyn ? b => Physics.bodyOf(b) : null, free);
  },
  /** the parts as the map is built from them: one turned only in quarter turns as the plain box it is (axisPart), one at
      an angle with its rotation on it (.rm); the rest as they are. (The same list back when nothing's turned) */
  prepParts(boxes) {
    let out = null;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b[11] && !b[12]) { if (out) out.push(b); continue; }
      if (!out) out = boxes.slice(0, i);
      // (its own properties ride along: .pr; a ball, a cylinder or a corner wedge is always its own shape, turned or not: .sh)
      const pr = partProps(b), sh = partShape(b), m = partRot(b[11]);
      let t;
      if (sh) { t = b.slice(0, 10); t.rm = m || PART_ID; }
      else if (!m) t = b.slice(0, 10);
      else { t = this.axisPart(b, m); if (!t) { t = b.slice(0, 10); t.rm = m; } }
      t.pr = pr; t.sh = sh; t.src = b;
      out.push(t);
    }
    return out || boxes;
  },
  /** a part turned only in quarter turns, as the plain box it comes to: its sizes along the world's axes, a ramp's rise
      turned with it. null when it's really at an angle, or a ramp no longer upright (a wedge on its side) */
  axisPart(b, m) {
    const out = b.slice(0, 10);
    for (let j = 0; j < 3; j++) {          // (each axis of the world: which of its own lies along it)
      let i = -1;
      for (let k = 0; k < 3; k++) {
        const v = Math.abs(m[j * 3 + k]);
        if (v > 1 - 1e-6) i = k; else if (v > 1e-6) return null;
      }
      if (i < 0) return null;
      out[3 + j] = b[3 + i];
    }
    if (b[9]) {
      if (m[4] < 1 - 1e-6) return null;
      const k = b[9][1] === 'x' ? 0 : 2, s = b[9][0] === '-' ? -1 : 1, wx = m[k] * s, wz = m[6 + k] * s;
      out[9] = Math.abs(wx) > 0.5 ? (wx > 0 ? '+x' : '-x') : (wz > 0 ? '+z' : '-z');
    }
    return out;
  },

  // ------------------------------------------------------------------ soft effects
  /* (their call, 2026-12-14: an explosion "not like cut from floor or wall ... just use like gradient
     transparency"): smoke, fire and an explosion's flash fade out where they come close to the map behind them,
     so where one goes into a floor or a wall there's no hard edge, it thins away. While any of them is on screen
     (soft.want, set each frame by what draws them), the map's solid parts are drawn first, depth only, half
     size, to a texture (depthPass); their shaders read it (SOFT_GLSL) */
  initSoft() {
    const u = { tDepth: { value: null }, softRes: { value: new THREE.Vector2(1, 1) }, softCam: { value: new THREE.Vector2(0.05, 1000) }, softOn: { value: 0 },
                softD: { value: new THREE.Vector3(0.15, 0.25, 1.0) } };
    this.soft = { u, rt: null, want: false, size: new THREE.Vector2(), mat: new THREE.MeshBasicMaterial({ colorWrite: false }), ok: true };
    // (the light seen by it too: the same lights both times, or every lit material would be checked over again each frame)
    this.sun.layers.enable(1);
  },
  /** the map's solid meshes, drawn into the depth (layer 1): not glass or anything else see-through */
  softTag(root) {
    root.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every(m => m && !m.transparent && m.visible !== false && m.colorWrite !== false)) o.layers.enable(1);
    });
  },
  /** the map's depth, for the soft effects (render, when they want it) */
  depthPass() {
    const S = this.soft, r = this.renderer, cam = this.camera;
    r.getDrawingBufferSize(S.size);
    const w = Math.max(1, S.size.x >> 1), h = Math.max(1, S.size.y >> 1);
    if (!S.rt || S.rt.width !== w || S.rt.height !== h) {
      if (S.rt) { S.rt.depthTexture.dispose(); S.rt.dispose(); }
      S.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      S.rt.texture.generateMipmaps = false;
      S.rt.depthTexture = new THREE.DepthTexture(w, h);
      S.rt.depthTexture.type = THREE.UnsignedIntType;
      S.u.tDepth.value = S.rt.depthTexture;
    }
    const mask = cam.layers.mask, ov = this.scene.overrideMaterial, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate;
    sm.autoUpdate = false; sm.needsUpdate = false;           // (no shadows drawn for it)
    cam.layers.set(1);
    this.scene.overrideMaterial = S.mat;
    try {
      r.setRenderTarget(S.rt);
      r.clear(true, true, false);
      r.render(this.scene, cam);
      S.u.softOn.value = 1;
    } catch (e) {
      S.ok = false; S.u.softOn.value = 0;                      // (no depth textures here: hard edges, as before)
      console.warn('soft effects off:', e);
    }
    r.setRenderTarget(null);
    this.scene.overrideMaterial = ov;
    cam.layers.mask = mask;
    sm.autoUpdate = au; sm.needsUpdate = nu;
    S.u.softRes.value.copy(S.size);
    S.u.softCam.value.set(cam.near, cam.far);
  },

  /** one merged mesh per material for a list of boxes (the map, and the vote's map pictures). roofShadow: the roof
      slabs cast a shadow too (a map's theme.roofShadow: the lobby's) */
  meshesFor(boxes, roofShadow, prepped, cutUp) {
    if (!prepped) boxes = this.prepParts(boxes);
    // one mesh per material and look (how see-through, how reflective, whether it casts a shadow: each part's own)
    const map = new Map(), out = [];
    let look = null, lk = '', now = -1;
    const buckets = {
      get(k) {
        const key = k + '|' + lk;
        let q = map.get(key);
        if (!q) { q = []; q.k = k; q.look = look; q.sp = []; q.at = -1; map.set(key, q); }
        if (q.at !== now) { q.at = now; q.sp.push(now, q.length); }          // (which faces are whose: liveparts.js)
        return q;
      }
    };
    const cuts = cutUp || this.zCuts(boxes);
    boxes.forEach((b, i) => {
      now = i;
      const pr = b.pr !== undefined ? b.pr : partProps(b), t = partTr(b, pr);
      if (t >= 1) return;                     // (Transparency 1: not drawn, but solid if it collides: setBoxes)
      const kind = MatLib.has(b[7]) ? b[7] : 'stud', r = pr && pr.r > 0 ? Math.min(1, +pr.r) : 0, cs = pr && pr.cs === 0 ? 0 : 1;
      look = { t: Math.round(t * 1000) / 1000, r: Math.round(r * 1000) / 1000, cs }; lk = look.t + '|' + look.r + '|' + cs;
      this.pushBox(buckets, b[0], b[1], b[2], b[3], b[4], b[5], b[6], kind, b[9], cuts[i], b.rm, b.sh !== undefined ? b.sh : partShape(b));
    });
    for (const q of map.values()) {
      const k = q.k, L = q.look;
      const mesh = new THREE.Mesh(this.buildGeometry(q), this.matFor(k, L.t, L.r));
      mesh.userData.kind = k; mesh.userData.look = L; mesh.userData.sp = q.sp;
      // everything casts a shadow but what you see through (the old maps' glass), roof slabs (but the lobby's), the lights on
      // them, a force field, and what's had its Cast shadow turned off
      mesh.castShadow = L.cs === 1 && L.t < 0.3 && (k !== 'ceil' || !!roofShadow) && k !== 'ceilLight' && k !== 'field';
      if (mesh.castShadow) mesh.layers.enable(2);          // (in the map's lights' own shadows too: lighting.js tiles)
      mesh.receiveShadow = k !== 'neon' && k !== 'ceilLight' && k !== 'field';
      if (L.t > 0 || k === 'field') mesh.renderOrder = 1;          // (see-through: after the solid ones)
      mesh.matrixAutoUpdate = false;
      out.push(mesh);
    }
    return out;
  },
  /** where a face of material kind goes: a Plastic part's sides are smooth (its grain is on its top), and so is anything
      the game has no picture for */
  bucketOf(buckets, kind, top) { return buckets.get(kind === 'stud' ? (top ? 'stud' : 'smooth') : MatLib.has(kind) ? kind : 'smooth'); },

  /** a ramp: a wedge rising toward `shape` ('+x', '-x', '+z' or '-z'), built rising toward +x and turned */
  pushRamp(buckets, x, y, z, sx, sy, sz, col, kind, shape) {
    for (const [n, vs, top, shade] of this.rampFaces(sx, sy, sz, shape)) {
      this.bucketOf(buckets, kind, top).push({ n, v: vs.map(q => [q[0] + x, q[1] + y, q[2] + z]), c: [col.r * shade, col.g * shade, col.b * shade], top, tile: MatLib.uv(kind) });
    }
  },
  /** a ramp's five faces round its middle: [normal, corners, top (its slope), shade] */
  rampFaces(sx, sy, sz, shape) {
    const alongZ = shape[1] === 'z', neg = shape[0] === '-';
    const hl = (alongZ ? sz : sx) / 2, hw = (alongZ ? sx : sz) / 2, hy = sy / 2;
    const turn = alongZ ? (neg ? p => [p[2], p[1], -p[0]] : p => [-p[2], p[1], p[0]]) : (neg ? p => [-p[0], p[1], -p[2]] : p => p);
    const A = [-hl, -hy, -hw], B = [-hl, -hy, hw], C = [hl, -hy, -hw], D = [hl, -hy, hw], E = [hl, hy, -hw], F = [hl, hy, hw];
    const len = Math.hypot(2 * hl, 2 * hy);
    const faces = [[[0, -1, 0], [A, C, D, B], 0.8, false], [[1, 0, 0], [D, C, E, F], 0.9, false],
      [[-2 * hy / len, 2 * hl / len, 0], [B, F, E, A], 1.0, true], [[0, 0, 1], [B, D, F, B], 0.95, false], [[0, 0, -1], [C, A, A, E], 0.95, false]];
    return faces.map(([n, vs, shade, top]) => [turn(n), vs.map(turn), top, shade]);
  },
  /** a box's six faces round its middle: [normal, corners (ccw seen from outside), top]. pushBox's order */
  boxFaces(sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    return [
      [[0, 1, 0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]], true],
      [[0, -1, 0], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]], false],
      [[1, 0, 0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]], false],
      [[-1, 0, 0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], false],
      [[0, 0, 1], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], false],
      [[0, 0, -1], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]], false]
    ];
  },
  /** a part at an angle (m: partRot): its faces, a box's six or a ramp's five, built round its middle, turned and moved to
      its place. Each face shaded by which way it looks now (as a box's are by its side), its texture laid along the
      part's own sides (U, V: buildGeometry), as a turned Roblox part's is */
  pushTurned(buckets, x, y, z, sx, sy, sz, col, kind, shape, m, sh) {
    const faces = sh ? this.shapeFaces(sx, sy, sz, sh) : shape ? this.rampFaces(sx, sy, sz, shape) : this.boxFaces(sx, sy, sz);
    const own = [[m[0], m[3], m[6]], [m[1], m[4], m[7]], [m[2], m[5], m[8]]];      // (its x, y, z in the world)
    const turn = p => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    const shadeOf = w => (w[1] < 0 ? (kind === 'ceil' ? 1.0 : 0.9 + 0.1 * w[1]) : 0.9 + 0.1 * w[1]);
    const tile = MatLib.uv(kind);
    // (its picture a whole number of times round a ball or a cylinder, where that's near enough as it is: no join there)
    let fit = 1;
    if (tile && (sh === 'ball' || sh === 'cyl')) { const l = Math.PI * (sh === 'ball' ? Math.min(sx, sy, sz) : Math.min(sy, sz)) * tile, k = Math.max(1, Math.round(l)) / l; if (k > 0.8 && k < 1.25) fit = k; }
    for (const f of faces) {
      const n = f[0], vs = f[1], ns = f[4], uvs = f[5], top = f[2] || !!ns;          // (a curved one: the same all over, a Plastic one's grain too)
      const wn = turn(n), shade = shadeOf(wn);
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), flat = ay >= ax && ay >= az;
      const q = { n: wn, v: vs.map(p => { const w = turn(p); return [w[0] + x, w[1] + y, w[2] + z]; }), c: [col.r * shade, col.g * shade, col.b * shade], top,
        tile, U: flat ? own[0] : (ax >= az ? own[2] : own[0]), V: flat ? own[2] : own[1] };
      // (a curved one's corners each face their own way, lit and shaded so: smooth; laid on its picture round it: uv)
      if (ns) { q.ns = ns.map(turn); q.cs = q.ns.map(w => { const s = shadeOf(w); return [col.r * s, col.g * s, col.b * s]; }); }
      if (uvs) q.uv = fit === 1 ? uvs : uvs.map(p => [sh === 'ball' ? p[0] * fit : p[0], p[1] * fit]);
      this.bucketOf(buckets, kind, sh && !ns ? wn[1] > 0.7 : top).push(q);
    }
  },
  /** a Ball, a Cylinder or a CornerWedge round its middle, as Roblox's (their ask, 2026-12-17): its faces, [normal, corners
      (outside: counterclockwise), top, -, each corner's normal (curved ones), each corner's place on its picture (units), a
      Ball's side (INST_FACES' key)] */
  shapeFaces(sx, sy, sz, sh) {
    const out = [];
    if (sh === 'cw') {
      // Roblox's CornerWedge: its peak over the +x, -z corner, upright triangles on its +x and -z sides, a slope down
      // toward -x and one down toward +z, its whole bottom flat
      const hx = sx / 2, hy = sy / 2, hz = sz / 2, L1 = Math.hypot(hx, hy), L2 = Math.hypot(hz, hy);
      const A = [-hx, -hy, -hz], B = [hx, -hy, -hz], C = [hx, -hy, hz], D = [-hx, -hy, hz], P = [hx, hy, -hz];
      out.push([[0, -1, 0], [A, B, C, D], false], [[1, 0, 0], [B, P, C, C], false], [[0, 0, -1], [A, P, B, B], false],
        [[-hy / L1, hx / L1, 0], [A, D, P, P], true], [[0, hz / L2, hy / L2], [D, C, P, P], true]);
      return out;
    }
    if (sh === 'cyl') {
      // Roblox's Cylinder: lying along its own x, as wide as the smaller of its other two sizes
      const hx = sx / 2, R = Math.min(sy, sz) / 2, N = clamp(Math.round(R * 12), 32, 64);
      for (let i = 0; i < N; i++) {
        const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0 = [0, c0, s0], n1 = [0, c1, s1], mid = [0, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)];
        out.push([mid, [[-hx, R * c0, R * s0], [-hx, R * c1, R * s1], [hx, R * c1, R * s1], [hx, R * c0, R * s0]], false, null, [n0, n1, n1, n0],
          [[-hx, a0 * R], [-hx, a1 * R], [hx, a1 * R], [hx, a0 * R]]]);
        out.push([[1, 0, 0], [[hx, 0, 0], [hx, R * c0, R * s0], [hx, R * c1, R * s1], [hx, R * c1, R * s1]], false]);
        out.push([[-1, 0, 0], [[-hx, 0, 0], [-hx, R * c1, R * s1], [-hx, R * c0, R * s0], [-hx, R * c0, R * s0]], false]);
      }
      return out;
    }
    // Roblox's Ball: as big as its smallest size. Six sides, a cube's swelled out round (BALL_SIDES), its material laid on
    // each by how far round the ball it is: as dense all over as on a block, straight on from one side to the next round its
    // middle and up over its front, with a clean join at the others, as Roblox's has. (Before (their asks, 2026-12-22, "the
    // ball is buggy", then "fix the Ball's texture"): wrapped like a globe, then each little facet from whichever side it
    // faced most, which left torn edges where they changed over and stretched the picture between)
    const R = Math.min(sx, sy, sz) / 2, N = clamp(Math.round(R * 5) + 6, 9, 16), Q = Math.PI / 2;
    for (const [key, n, r, u, qa, qb] of BALL_SIDES) {
      const at = (i, j) => { const x = Math.tan((i / N - 0.5) * Q), y = Math.tan((j / N - 0.5) * Q), l = 1 / Math.hypot(1, x, y); return [0, 1, 2].map(k => (n[k] + r[k] * x + u[k] * y) * l); };
      const uv = (i, j) => [(i / N - 0.5 + qa) * Q * R, (j / N - 0.5 + qb) * Q * R];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const ns = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        out.push([at(i + 0.5, j + 0.5), ns.map(p => [p[0] * R, p[1] * R, p[2] * R]), true, null, ns, [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)], key]);
      }
    }
    return out;
  },

  /** Z-fighting (their report, 2026-12-08). Two faces at (nearly) the same depth flicker, so for
      each face of each box this finds where another box would draw over it:
      - a box sitting on it whose own face is only just in front (stacked floors 0.01-0.05 apart, a
        light strip laid on a floor, a pad's layers): that part of the lower face is hidden anyway;
      - a box whose face lies in the same plane, facing the same way (walls overlapping at a
        corner, a light strip flush with a lintel): the later box in the list keeps its face.
      only: just these boxes' (their places in the list); gone: those that aren't there any more (liveparts.js).
      Returns per box: undefined (drawn whole) or, per face (pushBox's order), the pieces left as
      [lo, hi, lo, hi] on the face's two other axes (lower axis first). Ramps aren't cut and don't
      cut (a wedge isn't a box); glass doesn't cut (you see through it). */
  zCuts(boxes, only, gone) {
    const TOL = 0.002, NEAR = 0.1, AX = [1, 1, 0, 0, 2, 2];
    // (a part at an angle neither cuts nor is cut, as a ramp)
    const bx = boxes.map(b => ({ lo: [b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2], hi: [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2],
      ramp: !!b[9] || !!b.rm, solid: !b[9] && !b.rm && partTr(b, b.pr !== undefined ? b.pr : partProps(b)) === 0 }));      // (see-through: neither cuts)
    const sub = (list, u0, u1, v0, v1) => {
      const out = [];
      for (const r of list) {
        if (r[1] <= u0 || r[0] >= u1 || r[3] <= v0 || r[2] >= v1) { out.push(r); continue; }
        const m0 = Math.max(r[0], u0), m1 = Math.min(r[1], u1);
        if (r[0] < u0) out.push([r[0], u0, r[2], r[3]]);
        if (r[1] > u1) out.push([u1, r[1], r[2], r[3]]);
        if (r[2] < v0) out.push([m0, m1, r[2], v0]);
        if (r[3] > v1) out.push([m0, m1, v1, r[3]]);
      }
      return out.filter(r => r[1] - r[0] > 1e-4 && r[3] - r[2] > 1e-4);
    };
    return bx.map((A, ia) => {
      if (A.ramp || (only && !only.has(ia))) return undefined;
      let res;
      for (let f = 0; f < 6; f++) {
        const a = AX[f], out = f % 2 === 0, i = a === 0 ? 1 : 0, j = a === 2 ? 1 : 2;
        const p = out ? A.hi[a] : -A.lo[a];          // the face, measured outward
        let rects = null;
        for (let ib = 0; ib < bx.length; ib++) {
          const B = bx[ib];
          if (ib === ia || !B.solid || (gone && gone.has(ib))) continue;
          const u0 = Math.max(A.lo[i], B.lo[i]), u1 = Math.min(A.hi[i], B.hi[i]);
          if (u1 - u0 <= TOL) continue;
          const v0 = Math.max(A.lo[j], B.lo[j]), v1 = Math.min(A.hi[j], B.hi[j]);
          if (v1 - v0 <= TOL) continue;
          const b0 = out ? B.lo[a] : -B.hi[a], b1 = out ? B.hi[a] : -B.lo[a];
          const onTop = b0 <= p + TOL && b1 > p + TOL && b1 <= p + NEAR;
          const samePlane = Math.abs(b1 - p) <= TOL && ib > ia;
          if (!onTop && !samePlane) continue;
          rects = sub(rects || [[A.lo[i], A.hi[i], A.lo[j], A.hi[j]]], u0, u1, v0, v1);
          if (!rects.length) break;
        }
        if (rects) (res = res || [])[f] = rects;
      }
      return res;
    });
  },

  pushBox(buckets, x, y, z, sx, sy, sz, color, kind, shape, cuts, rm, sh) {
    const col = new THREE.Color(color);
    if (rm) { this.pushTurned(buckets, x, y, z, sx, sy, sz, col, kind, shape, rm, sh); return; }
    if (shape) { this.pushRamp(buckets, x, y, z, sx, sy, sz, col, kind, shape); return; }
    // faces: [normal, 4 corners] (ccw seen from outside)
    const F = this.boxFaces(sx, sy, sz);
    for (let f = 0; f < 6; f++) {
      const top = f === 0, pieces = cuts && cuts[f];
      if (pieces && !pieces.length) continue;          // all of it under other boxes (zCuts)
      const target = this.bucketOf(buckets, kind, top);
      // subtle side shading baked into colour (cheap fake AO at the bottom; a ceiling's underside
      // is what you see of it, so it stays light)
      const shade = f === 1 ? (kind === 'ceil' ? 1.0 : 0.8) : (top ? 1.0 : (f < 4 ? 0.9 : 0.95));
      const c = [col.r * shade, col.g * shade, col.b * shade], tile = MatLib.uv(kind);
      if (!pieces) { target.push({ n: F[f][0], v: F[f][1].map(p => [p[0] + x, p[1] + y, p[2] + z]), c, top, tile }); continue; }
      // what's left of a cut face: each piece takes the face's corners (same winding), moved to
      // its own edges; the textures are laid in world space, so the pieces join seamlessly
      const a = f < 2 ? 1 : (f < 4 ? 0 : 2), i = a === 0 ? 1 : 0, j = a === 2 ? 1 : 2;
      for (const r of pieces) {
        target.push({ n: F[f][0], v: F[f][1].map(p => { const q = [p[0] + x, p[1] + y, p[2] + z]; q[i] = p[i] > 0 ? r[1] : r[0]; q[j] = p[j] > 0 ? r[3] : r[2]; return q; }), c, top, tile });
      }
    }
  },

  buildGeometry(quads) {
    const n = quads.length;
    const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), colr = new Float32Array(n * 12), uv = new Float32Array(n * 8);
    const idx = new (n * 4 > 65535 ? Uint32Array : Uint16Array)(n * 6);
    for (let i = 0; i < n; i++) {
      const q = quads[i];
      for (let k = 0; k < 4; k++) {
        const p = q.v[k];
        pos.set(p, i * 12 + k * 3);
        nor.set(q.ns ? q.ns[k] : q.n, i * 12 + k * 3);           // (a curved shape's: each corner its own, shapeFaces)
        colr.set(q.cs ? q.cs[k] : q.c, i * 12 + k * 3);
        if (q.uv && (q.tile || q.top)) {
          // (round a ball or a cylinder: by the distance round it)
          const s = q.tile || 1;
          uv[i * 8 + k * 2] = q.uv[k][0] * s; uv[i * 8 + k * 2 + 1] = q.uv[k][1] * s;
        } else if (q.U && (q.tile || q.top)) {
          // a part at an angle (pushTurned): its texture along its own sides
          const s = q.tile || 1, U = q.U, V = q.V;
          uv[i * 8 + k * 2] = (p[0] * U[0] + p[1] * U[1] + p[2] * U[2]) * s;
          uv[i * 8 + k * 2 + 1] = (p[0] * V[0] + p[1] * V[1] + p[2] * V[2]) * s;
        } else if (q.tile) {
          // world-space panels on every face (a ramp's slope by its steepest side), 8 units per texture
          const ax = Math.abs(q.n[0]), ay = Math.abs(q.n[1]), az = Math.abs(q.n[2]);
          const flat = ay >= ax && ay >= az;
          const u = flat ? p[0] : (ax >= az ? p[2] : p[0]);
          const v = flat ? p[2] : p[1];
          uv[i * 8 + k * 2] = u * q.tile; uv[i * 8 + k * 2 + 1] = v * q.tile;
        } else if (q.top) { uv[i * 8 + k * 2] = p[0]; uv[i * 8 + k * 2 + 1] = p[2]; }
        else { uv[i * 8 + k * 2] = 0.03; uv[i * 8 + k * 2 + 1] = 0.03; }
      }
      const b = i * 4;
      idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return geo;
  },

  // ------------------------------------------------------------------ colliders
  addCollider(minX, minY, minZ, maxX, maxY, maxZ, tag, shape) {
    // thin posts (lamps, trunks) don't pull the 3rd-person camera in, so it doesn't jump around them
    const thin = (maxX - minX) < 0.9 && (maxZ - minZ) < 0.9;
    const b = { minX, minY, minZ, maxX, maxY, maxZ, s: 0, tag: tag || null, thin, ramp: null };
    if (shape) {
      // a ramp: solid under a slope from minY (low side) to maxY (the side it rises toward)
      const z = shape[1] === 'z', a0 = z ? minZ : minX, a1 = z ? maxZ : maxX;
      b.ramp = { z, s: shape[0] === '-' ? -1 : 1, a0, a1, k: (maxY - minY) / (a1 - a0) };
    }
    this.colliders.push(b);
    this.gridPut(b, this.grid);
    return b;
  },
  /** into the cells of a grid (the colliders', or the skins') under its box */
  gridPut(b, grid) {
    const c = this.cell;
    for (let gx = Math.floor(b.minX / c); gx <= Math.floor(b.maxX / c); gx++) {
      for (let gz = Math.floor(b.minZ / c); gz <= Math.floor(b.maxZ / c); gz++) {
        const key = gx * 4096 + gz;
        let list = grid.get(key);
        if (!list) { list = []; grid.set(key, list); }
        list.push(b);
      }
    }
  },

  /** a part at an angle (partRot m; shape: a ramp's rise, along its own x or z): a collider with the box round it (min..max,
      for the grid and quick misses) and its own shape (o): its middle, half sizes, rotation, a ramp's slope (w), and the
      axes it's tested on (A, for obbSat: the world's three, its faces' normals and each world axis crossed with each of its
      edges, each with how far along it the part reaches) */
  addObb(x, y, z, sx, sy, sz, m, shape, sh) {
    const o = this.solidOf(x, y, z, sx, sy, sz, m, shape, sh), L = o.lo, H = o.hi;
    const b = { minX: L[0], minY: L[1], minZ: L[2], maxX: H[0], maxY: H[1], maxZ: H[2], s: 0, tag: null, thin: (H[0] - L[0]) < 0.9 && (H[2] - L[2]) < 0.9, ramp: null, o };
    this.colliders.push(b);
    this.gridPut(b, this.grid);
    return b;
  },
  /** a part's own solid (addObb's o; the Map Studio's picking too): k its kind ('box', 'ramp', or a shape: 'ball' (R its
      radius, tested exactly), 'cyl' or 'cw' (P: its sides as planes in its own frame, [nx, ny, nz, d] each: inside is
      n.p <= d; a cylinder's round side as a many-sided one, close enough to its drawing)); lo, hi the box round it */
  solidOf(x, y, z, sx, sy, sz, m, shape, sh) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, o = { x, y, z, hx, hy, hz, m, w: null, A: null, P: null, k: sh || (shape ? 'ramp' : 'box'), R: 0, lo: null, hi: null };
    if (sh === 'ball') {
      const R = o.R = Math.min(hx, hy, hz);
      o.lo = [x - R, y - R, z - R]; o.hi = [x + R, y + R, z + R];
      return o;
    }
    const P = [], faces0 = [], edges0 = [], planes = [];
    if (sh === 'cyl') {
      // (sides close enough to round: never more than 0.03 off its drawing, up to 64 of them)
      const R = o.R = Math.min(hy, hz), N = clamp(2 * Math.ceil(Math.PI * Math.sqrt(R / 0.06) / 2), 12, 64), k = 1 / Math.cos(Math.PI / N);
      planes.push(1, 0, 0, hx, -1, 0, 0, hx);
      faces0.push([1, 0, 0]); edges0.push([1, 0, 0]);
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), b = a + Math.PI / N;
        planes.push(0, c, s, R);
        if (i < N / 2) { faces0.push([0, c, s]); edges0.push([0, -Math.sin(b), Math.cos(b)]); }
        P.push([-hx, R * k * Math.cos(b), R * k * Math.sin(b)], [hx, R * k * Math.cos(b), R * k * Math.sin(b)]);
      }
    } else if (sh === 'cw') {
      const L1 = Math.hypot(hx, hy), L2 = Math.hypot(hz, hy);
      planes.push(0, -1, 0, hy, 1, 0, 0, hx, 0, 0, -1, hz, -hy / L1, hx / L1, 0, 0, 0, hz / L2, hy / L2, 0);
      P.push([-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], [hx, hy, -hz]);
      faces0.push([0, 1, 0], [1, 0, 0], [0, 0, 1], [-hy / L1, hx / L1, 0], [0, hz / L2, hy / L2]);
      edges0.push([1, 0, 0], [0, 1, 0], [0, 0, 1], [hx, hy, -hz], [0, hy, -hz], [hx, hy, 0]);
    }
    if (planes.length) o.P = new Float64Array(planes);
    return this.finishSolid(o, P, faces0, edges0, shape);
  },
  finishSolid(o, P, faces0, edges0, shape) {
    const { x, y, z, hx, hy, hz, m } = o;
    const own = [[m[0], m[3], m[6]], [m[1], m[4], m[7]], [m[2], m[5], m[8]]];
    const turn = p => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    let faces, edges;
    if (o.P) { faces = faces0.map(turn); edges = edges0.map(turn); }      // (a cylinder, a corner wedge: solidOf's)
    else {
      faces = own.slice(); edges = own.slice();
      if (shape) {
        const zr = shape[1] === 'z', s = shape[0] === '-' ? -1 : 1, hl = zr ? hz : hx, hw = zr ? hx : hz;
        o.w = { z: zr, s, hl, k: hy / hl };
        const at = (c, yy, w) => (zr ? [w, yy, c] : [c, yy, w]);
        for (const w of [-hw, hw]) P.push(at(-s * hl, -hy, w), at(s * hl, -hy, w), at(s * hl, hy, w));
        // (a ramp: its slope's normal, and the slope's line up it)
        const W2 = o.w, L = Math.hypot(1, W2.k), at2 = (c, yy) => (W2.z ? [0, yy, c] : [c, yy, 0]);
        faces.push(turn(at2(-W2.s * W2.k / L, 1 / L)));
        edges.push(turn(at2(1 / L, W2.s * W2.k / L)));
      } else for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) P.push([i * hx, j * hy, k * hz]);
    }
    const V = P.map(p => { const q = turn(p); return [q[0] + x, q[1] + y, q[2] + z]; });
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const v of V) for (let i = 0; i < 3; i++) { if (v[i] < lo[i]) lo[i] = v[i]; if (v[i] > hi[i]) hi[i] = v[i]; }
    o.lo = lo; o.hi = hi;
    // the axes a character's box is tested along (SAT): the world's three, its faces' normals, each world axis crossed with
    // each of its edges; one of each way (a cylinder's many sides would give the same ones over again)
    const W = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], axes = [];
    const add = n => { for (const a of axes) if (Math.abs(a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) > 0.99999) return; axes.push(n); };
    for (const n of W.concat(faces)) { const l = Math.hypot(n[0], n[1], n[2]); if (l > 1e-9) add([n[0] / l, n[1] / l, n[2] / l]); }
    for (const a of W) for (const e of edges) {
      const cx = a[1] * e[2] - a[2] * e[1], cy = a[2] * e[0] - a[0] * e[2], cz = a[0] * e[1] - a[1] * e[0], l = Math.hypot(cx, cy, cz);
      if (l > 1e-6) add([cx / l, cy / l, cz / l]);
    }
    const A = [];
    for (const n of axes) {
      let a0 = Infinity, a1 = -Infinity;
      for (const v of V) { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      A.push(n[0], n[1], n[2], a0, a1);
    }
    o.A = new Float64Array(A);
    return o;
  },
  /** a ray in an angled part's own frame (from l along d) against it: res.t0 and res.t1 where it goes in and out, and the face
      it goes in by (res.ax: 0-2 its own x, y, z, res.sg that face's side; 3 a ramp's slope). false: it misses */
  obbHit(o, lx, ly, lz, dx, dy, dz, res) {
    if (o.k === 'ball') {
      // (a ball: exactly; res.ax 5, the normal where it goes in: res.nx, ny, nz)
      const dd = dx * dx + dy * dy + dz * dz, b = (lx * dx + ly * dy + lz * dz) / dd, c = (lx * lx + ly * ly + lz * lz - o.R * o.R) / dd, q = b * b - c;
      if (q < 0) return false;
      const sq = Math.sqrt(q);
      res.t0 = -b - sq; res.t1 = -b + sq; res.ax = 5;
      res.nx = (lx + dx * res.t0) / o.R; res.ny = (ly + dy * res.t0) / o.R; res.nz = (lz + dz * res.t0) / o.R;
      return true;
    }
    if (o.P) {
      // (its sides as planes: in past each it faces, out past each it leaves by; res.ax 4, res.f the plane it goes in by)
      const P = o.P;
      let a0 = -Infinity, a1 = Infinity, f = -1;
      for (let i = 0; i < P.length; i += 4) {
        const dn = P[i] * dx + P[i + 1] * dy + P[i + 2] * dz, dist = P[i + 3] - (P[i] * lx + P[i + 1] * ly + P[i + 2] * lz);
        if (Math.abs(dn) < 1e-12) { if (dist < 0) return false; continue; }
        const t = dist / dn;
        if (dn < 0) { if (t > a0) { a0 = t; f = i; } } else if (t < a1) a1 = t;
        if (a0 > a1) return false;
      }
      res.t0 = a0; res.t1 = a1; res.ax = 4; res.f = f;
      return true;
    }
    let t0 = -Infinity, t1 = Infinity, ax = -1, sg = 0;
    for (let i = 0; i < 3; i++) {
      const l = i === 0 ? lx : i === 1 ? ly : lz, d = i === 0 ? dx : i === 1 ? dy : dz, h = i === 0 ? o.hx : i === 1 ? o.hy : o.hz;
      if (Math.abs(d) < 1e-12) { if (l < -h || l > h) return false; continue; }
      let ta = (-h - l) / d, tb = (h - l) / d, s = -1;
      if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
      if (ta > t0) { t0 = ta; ax = i; sg = s; }
      if (tb < t1) t1 = tb;
      if (t0 > t1) return false;
    }
    const w = o.w;
    if (w) {
      // a ramp: under its slope too (g0 + g1 t <= 0), as the old ramps' (raycast)
      const lc = w.z ? lz : lx, dc = w.z ? dz : dx;
      const g0 = ly + o.hy - w.k * (w.s > 0 ? lc + w.hl : w.hl - lc), g1 = dy - w.k * w.s * dc;
      if (Math.abs(g1) < 1e-12) { if (g0 > 0) return false; }
      else if (g1 > 0) t1 = Math.min(t1, -g0 / g1);
      else { const e = -g0 / g1; if (e > t0) { t0 = e; ax = 3; } }
      if (t0 > t1) return false;
    }
    res.t0 = t0; res.t1 = t1; res.ax = ax; res.sg = sg;
    return true;
  },
  /** the world normal of the face a ray went in by (obbHit's res), into n (x, y, z) */
  obbNormal(o, res, n) {
    const m = o.m;
    let a = 0, b = 0, c = 0;
    if (res.ax === 4) { if (res.f >= 0) { a = o.P[res.f]; b = o.P[res.f + 1]; c = o.P[res.f + 2]; } }
    else if (res.ax === 5) { a = res.nx; b = res.ny; c = res.nz; }
    else if (res.ax === 3) { const w = o.w, L = Math.hypot(1, w.k); b = 1 / L; if (w.z) c = -w.s * w.k / L; else a = -w.s * w.k / L; }
    else if (res.ax === 0) a = res.sg; else if (res.ax === 1) b = res.sg; else c = res.sg;
    n.x = m[0] * a + m[1] * b + m[2] * c; n.y = m[3] * a + m[4] * b + m[5] * c; n.z = m[6] * a + m[7] * b + m[8] * c;
    return n;
  },
  _oh: { t0: 0, t1: 0, ax: 0, sg: 0, f: -1, nx: 0, ny: 0, nz: 0 },
  _on: { x: 0, y: 0, z: 0 },
  /** a world ray (o, d normalised) against an angled part: how far along it goes in (-1: it misses it, or starts in it), the
      face's normal into n if given */
  obbRay(b, o, d, n) {
    const B = b.o, m = B.m, px = o.x - B.x, py = o.y - B.y, pz = o.z - B.z, res = this._oh;
    if (!this.obbHit(B, m[0] * px + m[3] * py + m[6] * pz, m[1] * px + m[4] * py + m[7] * pz, m[2] * px + m[5] * py + m[8] * pz,
      m[0] * d.x + m[3] * d.y + m[6] * d.z, m[1] * d.x + m[4] * d.y + m[7] * d.z, m[2] * d.x + m[5] * d.y + m[8] * d.z, res) || res.t0 <= 0) return -1;
    if (n) this.obbNormal(B, res, n);
    return res.t0;
  },
  /** the up-and-down line through (x, z) in an angled part: where it's in it (out.top, out.bot) and the normal of its top
      there (out.nx, ny, nz); false where it misses it */
  obbCol(b, x, z, out) {
    const B = b.o, m = B.m, y0 = b.maxY + 1, px = x - B.x, py = y0 - B.y, pz = z - B.z, res = this._oh;
    if (!this.obbHit(B, m[0] * px + m[3] * py + m[6] * pz, m[1] * px + m[4] * py + m[7] * pz, m[2] * px + m[5] * py + m[8] * pz, -m[3], -m[4], -m[5], res)) return false;
    out.top = y0 - res.t0; out.bot = y0 - res.t1;
    const n = this.obbNormal(B, res, this._on);
    out.nx = n.x; out.ny = n.y; out.nz = n.z;
    return true;
  },
  _col: { top: 0, bot: 0, nx: 0, ny: 0, nz: 0 },
  /** a character's box (middle cx, cy, cz; half sizes r, hh, r) against an angled part, along each of the part's axes (SAT):
      false if they don't touch; else out (if given) the shortest way out of it, { x, y, z, d } */
  obbSat(b, cx, cy, cz, r, hh, out) {
    if (b.o.k === 'ball') {
      const o = b.o, qx = clamp(o.x, cx - r, cx + r), qy = clamp(o.y, cy - hh, cy + hh), qz = clamp(o.z, cz - r, cz + r);
      const dx = qx - o.x, dy = qy - o.y, dz = qz - o.z, d = Math.hypot(dx, dy, dz);
      if (d >= o.R) return false;
      if (out) { if (d > 1e-9) { out.x = dx / d; out.y = dy / d; out.z = dz / d; } else { out.x = 0; out.y = 1; out.z = 0; } out.d = o.R - d; }
      return true;
    }
    const A = b.o.A;
    let best = Infinity;
    for (let i = 0; i < A.length; i += 5) {
      const nx = A[i], ny = A[i + 1], nz = A[i + 2];
      const c = cx * nx + cy * ny + cz * nz, e = r * Math.abs(nx) + hh * Math.abs(ny) + r * Math.abs(nz);
      const up = A[i + 4] - (c - e), down = c + e - A[i + 3];
      if (up <= 0 || down <= 0) return false;
      if (out) {
        if (up < best) { best = up; out.x = nx; out.y = ny; out.z = nz; }
        if (down < best) { best = down; out.x = -nx; out.y = -ny; out.z = -nz; }
      }
    }
    if (out) out.d = best;
    return true;
  },
  /** a character (feet x, y, z; r across, hh high) in an angled part? Not if it stands on its top: feet on or over the top
      under its middle where that can be stood on (a ramp's way: the feet on the slope under the middle, its uphill side in it) */
  obbOver(b, x, y, z, r, hh) {
    if (x + r <= b.minX || x - r >= b.maxX || z + r <= b.minZ || z - r >= b.maxZ || y + hh <= b.minY || y >= b.maxY) return false;
    if (!this.obbSat(b, x, y + hh / 2, z, r, hh / 2, null)) return false;
    const c = this._col;
    return !(this.obbCol(b, x, z, c) && c.ny >= OBB_WALK && y >= c.top - 1e-3);
  },
  /** the top of an angled part that can be stood on under (x, z); r > 0: when it isn't under the middle, the highest under a
      footprint r across (its corners, its sides' middles). -Infinity: none, or too steep to stand on */
  obbTop(b, x, z, r) {
    const c = this._col;
    if (this.obbCol(b, x, z, c)) return c.ny >= OBB_WALK ? c.top : -Infinity;
    let best = -Infinity;
    if (r > 0) for (const f of OBB_FOOT) if (this.obbCol(b, x + f[0] * r, z + f[1] * r, c) && c.ny >= OBB_WALK && c.top > best) best = c.top;
    return best;
  },
  /** its underside over (x, z) (r > 0: or the lowest over a footprint r across); Infinity: none */
  obbBottom(b, x, z, r) {
    const c = this._col;
    if (this.obbCol(b, x, z, c)) return c.bot;
    let best = Infinity;
    if (r > 0) for (const f of OBB_FOOT) if (this.obbCol(b, x + f[0] * r, z + f[1] * r, c) && c.bot < best) best = c.bot;
    return best;
  },
  /** how much its top under (x, z) rises a unit along 'x' or 'z': a step onto its slope reaches that much further a unit moved */
  obbRise(b, x, z, axis) {
    const c = this._col;
    if (!this.obbCol(b, x, z, c) || c.ny < OBB_WALK) return 0;
    return Math.abs((axis === 'x' ? c.nx : c.nz) / c.ny);
  },
  /** its top under (x, z) is a slope that can be stood on: a jump into it rides up it, as up a ramp */
  obbSlope(b, x, z) { const c = this._col; return this.obbCol(b, x, z, c) && c.ny >= OBB_WALK && c.ny < 0.999; },
  /** out of an angled part sideways (its wall, a face too steep to stand on, a slanted underside over you): the shortest way
      along the ground (each of its axes: how far in along it, over how level it is), the move into it stopped, so you slide
      along it as along a wall. (A box is pushed back along the axis moved: stepCharacter) */
  obbPush(a, b, r, h, list) {
    if (b.o.k === 'ball') {
      const o = b.o, hh = (h - 0.04) / 2, cy = a.pos.y + 0.02 + hh, qy = clamp(o.y, cy - hh, cy + hh), dy = qy - o.y;
      if (Math.abs(dy) >= o.R) return;
      const rh = Math.sqrt(o.R * o.R - dy * dy);           // (how far out it reaches at the height it touches you)
      let ux = a.pos.x - o.x, uz = a.pos.z - o.z, l = Math.hypot(ux, uz);
      if (l < 1e-6) { ux = 1; uz = 0; l = 1; }
      ux /= l; uz /= l;
      const need = rh + r * (Math.abs(ux) + Math.abs(uz)) - l;
      if (need <= 0) return;
      this.shove(a, ux * (need + 0.0005), uz * (need + 0.0005), r, h, list);
      const vn = a.vel.x * ux + a.vel.z * uz;
      if (vn < 0) { a.vel.x -= vn * ux; a.vel.z -= vn * uz; }
      a.hitWall = true;
      return;
    }
    const A = b.o.A, hh = (h - 0.04) / 2, cx = a.pos.x, cy = a.pos.y + 0.02 + hh, cz = a.pos.z;
    let best = Infinity, ux = 0, uz = 0;
    for (let i = 0; i < A.length; i += 5) {
      const nx = A[i], ny = A[i + 1], nz = A[i + 2];
      const c = cx * nx + cy * ny + cz * nz, e = r * Math.abs(nx) + hh * Math.abs(ny) + r * Math.abs(nz);
      const up = A[i + 4] - (c - e), down = c + e - A[i + 3];
      if (up <= 0 || down <= 0) return;
      const l = Math.hypot(nx, nz);
      if (l < 0.05) continue;
      if (up / l < best) { best = up / l; ux = nx / l; uz = nz / l; }
      if (down / l < best) { best = down / l; ux = -nx / l; uz = -nz / l; }
    }
    if (best === Infinity) return;
    this.shove(a, ux * (best + 0.0005), uz * (best + 0.0005), r, h, list);
    const vn = a.vel.x * ux + a.vel.z * uz;
    if (vn < 0) { a.vel.x -= vn * ux; a.vel.z -= vn * uz; }
    a.hitWall = true;
  },
  /** what an angled part (a rolling ball) moves you by, as far as the walls let it (list: what's near): never into one. It did,
      and the wall then put you out at its other end: standing on a rolling ball, touching a wall, you were teleported away
      (their report, 2026-12-22) */
  shove(a, dx, dz, r, h, list) {
    const y = a.pos.y + 0.02, top = y + h - 0.04;
    for (const axis of ['x', 'z']) {
      const d = axis === 'x' ? dx : dz, at = a.pos[axis], X = axis === 'x', across = X ? a.pos.z : a.pos.x;
      if (!d) continue;
      let to = at + d;
      for (const c of list) {
        if (c.o || c.ramp || top <= c.minY || y >= c.maxY) continue;
        if (across + r <= (X ? c.minZ : c.minX) || across - r >= (X ? c.maxZ : c.maxX)) continue;
        const lo = X ? c.minX : c.minZ, hi = X ? c.maxX : c.maxZ;
        if (d > 0) { if (at + r <= lo && to + r > lo) to = Math.max(at, lo - r - 0.0005); }
        else if (at - r >= hi && to - r < hi) to = Math.min(at, hi + r + 0.0005);
      }
      a.pos[axis] = to;
    }
  },
  /** out of a plain box the shortest way sideways: one you were already in before you moved (it came at you, or something put
      you in it). By the way you're going, as when you walk into one, would be its far end */
  boxOut(a, b, r) {
    const p = a.pos, v = a.vel, x0 = p.x + r - b.minX, x1 = b.maxX - p.x + r, z0 = p.z + r - b.minZ, z1 = b.maxZ - p.z + r, m = Math.min(x0, x1, z0, z1);
    if (m === x0) { p.x = b.minX - r - 0.0005; v.x = Math.min(0, v.x); }
    else if (m === x1) { p.x = b.maxX + r + 0.0005; v.x = Math.max(0, v.x); }
    else if (m === z0) { p.z = b.minZ - r - 0.0005; v.z = Math.min(0, v.z); }
    else { p.z = b.maxZ + r + 0.0005; v.z = Math.max(0, v.z); }
    a.hitWall = true;
  },
  /** the up-and-down move into an angled part (yPrev: the feet before it): landed on its top if that can be stood on and was
      under the feet before the fall; the head against its underside if that was over the head before the jump. Else it's
      beside it: true (pushed out sideways after: stepCharacter) */
  obbVertical(a, b, r, h, yPrev) {
    if (a.vel.y <= 0) {
      const top = this.obbTop(b, a.pos.x, a.pos.z, r);
      if (top > -Infinity && top <= yPrev + 0.05) {
        a.pos.y = top;
        if (a.vel.y < 0) a.landSpeed = -a.vel.y;
        a.vel.y = 0; a.grounded = true;
        return false;
      }
    } else {
      const bot = this.obbBottom(b, a.pos.x, a.pos.z, r);
      if (bot < Infinity && bot >= yPrev + a.height - 0.05) { a.pos.y = bot - a.height - 0.001; a.vel.y = 0; return false; }
    }
    return true;
  },
  /** a ball (q: x, y, z, r; a ragdoll's point, ragdoll.js) out of an angled part the shortest way: false if it isn't in it, 'up'
      when that way is up (it lies on it), else true */
  ballOut(b, q) {
    const B = b.o, m = B.m, r = q.r, w = B.w, px = q.x - B.x, py = q.y - B.y, pz = q.z - B.z;
    if (B.k === 'ball') {
      const d = Math.hypot(px, py, pz), need = B.R + r - d;
      if (need <= 0) return false;
      const ux = d > 1e-9 ? px / d : 0, uy = d > 1e-9 ? py / d : 1, uz = d > 1e-9 ? pz / d : 0;
      q.x += ux * need; q.y += uy * need; q.z += uz * need;
      return uy > 0.5 ? 'up' : true;
    }
    const L = [m[0] * px + m[3] * py + m[6] * pz, m[1] * px + m[4] * py + m[7] * pz, m[2] * px + m[5] * py + m[8] * pz], H = [B.hx, B.hy, B.hz];
    if (B.P) {
      // (its sides as planes: out by the one it's least far into)
      const P = B.P;
      let best = -Infinity, f = 0;
      for (let i = 0; i < P.length; i += 4) {
        const s2 = P[i] * L[0] + P[i + 1] * L[1] + P[i + 2] * L[2] - P[i + 3];
        if (s2 >= r) return false;
        if (s2 > best) { best = s2; f = i; }
      }
      const n0 = P[f], n1 = P[f + 1], n2 = P[f + 2], need = r - best;
      const wx = m[0] * n0 + m[1] * n1 + m[2] * n2, wy = m[3] * n0 + m[4] * n1 + m[5] * n2, wz = m[6] * n0 + m[7] * n1 + m[8] * n2;
      q.x += wx * need; q.y += wy * need; q.z += wz * need;
      return wy > 0.5 ? 'up' : true;
    }
    let best = Infinity, ax = -1, sg = 0, n0 = 0, n1 = 0, n2 = 0;
    for (let i = 0; i < 3; i++) for (let s = -1; s <= 1; s += 2) {
      if (w && ((i === 1 && s > 0) || (i === (w.z ? 2 : 0) && s === -w.s))) continue;      // (a ramp: its slope in place of its top and low end)
      const d = H[i] + r - s * L[i];
      if (d <= 0) return false;
      if (d < best) { best = d; ax = i; sg = s; }
    }
    if (w) {
      const Lk = Math.hypot(1, w.k), nc = -w.s * w.k / Lk, ny = 1 / Lk, lc = w.z ? L[2] : L[0];
      const d = r - ((lc - w.s * w.hl) * nc + (L[1] - B.hy) * ny);
      if (d <= 0) return false;
      if (d < best) { best = d; ax = 3; n1 = ny; if (w.z) n2 = nc; else n0 = nc; }
    }
    if (ax === 0) n0 = sg; else if (ax === 1) n1 = sg; else if (ax === 2) n2 = sg;
    const wx = m[0] * n0 + m[1] * n1 + m[2] * n2, wy = m[3] * n0 + m[4] * n1 + m[5] * n2, wz = m[6] * n0 + m[7] * n1 + m[8] * n2;
    q.x += wx * best; q.y += wy * best; q.z += wz * best;
    return wy > 0.5 ? 'up' : true;
  },

  /** a thin drawn box nothing collides with (a floor's tile slab over the ground, a stripe on it): kept only so a
      shot's mark lies on it, not on the collider under it (skinTop) */
  addSkin(minX, minY, minZ, maxX, maxY, maxZ) {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, s: 0 };
    this.skins.push(b);
    this.gridPut(b, this.skinGrid);
    return b;
  },
  /** a collider (or a skin) taken out: its part isn't there any more, or is one that moves now (liveparts.js) */
  dropCollider(b) {
    const c = this.cell;
    for (const [list, grid] of [[this.colliders, this.grid], [this.skins, this.skinGrid]]) {
      const i = list.indexOf(b);
      if (i < 0) continue;
      list.splice(i, 1);
      for (let gx = Math.floor(b.minX / c); gx <= Math.floor(b.maxX / c); gx++) for (let gz = Math.floor(b.minZ / c); gz <= Math.floor(b.maxZ / c); gz++) {
        const l = grid.get(gx * 4096 + gz), j = l ? l.indexOf(b) : -1;
        if (j >= 0) l.splice(j, 1);
      }
    }
  },
  /** the top of what's drawn over (x, z) lying on a floor at height y: a skin (addSkin) resting there, up to 0.2
      thick (the highest, if they're stacked); y if there's none */
  skinTop(x, z, y) {
    let top = y;
    const list = this.query(x, z, x, z, this._sq, this.skinGrid, this.skins);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ || b.minY > y + 0.01 || b.maxY < y || b.maxY > y + 0.2) continue;
      if (b.maxY > top) top = b.maxY;
    }
    return top;
  },
  /** a ramp's surface height over (x, z) (clamped to its ends) */
  rampTop(b, x, z) {
    const r = b.ramp, c = r.z ? z : x;
    return b.minY + clamp(r.s > 0 ? c - r.a0 : r.a1 - c, 0, r.a1 - r.a0) * r.k;
  },
  /** the top of a collider over (x, z): its flat top, or a ramp's slope there; an angled part's that can be stood on (r: or
      under a footprint r across; -Infinity: none) */
  topAt(b, x, z, r) { return b.o ? this.obbTop(b, x, z, r || 0) : b.ramp ? this.rampTop(b, x, z) : b.maxY; },
  /** feet at (x, y, z) standing on a ramp's slope: how much it rises a unit along x and along z there (out.x,
      out.z); nothing on the flat, past a ramp's ends, or on something else (a slide's pull down it: Agent.update). An
      angled part's sloped top too */
  slopeAt(x, y, z, out) {
    out.x = 0; out.z = 0;
    const list = this.query(x, z, x, z, this._sl);
    for (const b of list) {
      if (b.o) {
        const c = this._col;
        if (this.obbCol(b, x, z, c) && c.ny >= OBB_WALK && c.ny < 0.9999 && Math.abs(c.top - y) <= 0.05) { out.x = -c.nx / c.ny; out.z = -c.nz / c.ny; break; }
        continue;
      }
      const r = b.ramp;
      if (!r || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const c = r.z ? z : x;
      if (c <= r.a0 || c >= r.a1 || Math.abs(this.rampTop(b, x, z) - y) > 0.05) continue;
      if (r.z) out.z = r.s * r.k; else out.x = r.s * r.k;
      break;
    }
    return out;
  },
  _sl: [],

  /** candidate colliders overlapping an XZ rectangle (deduped); or skins (grid, all: skinGrid, skins) */
  query(minX, minZ, maxX, maxZ, out, grid, all) {
    out.length = 0;
    const c = this.cell, g = grid || this.grid;
    const st = ++this.stamp;
    const gx0 = Math.floor(minX / c), gx1 = Math.floor(maxX / c), gz0 = Math.floor(minZ / c), gz1 = Math.floor(maxZ / c);
    const dyn = !grid && this.dyn.length ? this.dyn : null;       // (the parts that fall: physics.js)
    if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 400) { for (const b of (all || this.colliders)) out.push(b); if (dyn) for (const b of dyn) out.push(b); return out; }
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = g.get(gx * 4096 + gz);
        if (!list) continue;
        for (const b of list) { if (b.s !== st) { b.s = st; out.push(b); } }
      }
    }
    if (dyn) for (const b of dyn) if (b.maxX >= minX && b.minX <= maxX && b.maxZ >= minZ && b.minZ <= maxZ) out.push(b);
    return out;
  },

  /** distance along dir (normalised) to the first collider or the ground, capped at maxDist */
  raycast(o, d, maxDist, forCamera) {
    let best = maxDist;
    if (d.y < -1e-6 && o.y > 0) { const tg = -o.y / d.y; if (tg < best) best = tg; }
    const ex = o.x + d.x * maxDist, ez = o.z + d.z * maxDist;
    const list = this.query(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), this._rq);
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (forCamera && b.thin) continue;
      if (b.o) { const t = this.obbRay(b, o, d, null); if (t > 0 && t < best) best = t; continue; }      // (at an angle)
      let t1 = (b.minX - o.x) * ix, t2 = (b.maxX - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (b.minY - o.y) * iy; t2 = (b.maxY - o.y) * iy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.minZ - o.z) * iz; t2 = (b.maxZ - o.z) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (b.ramp && tmax >= tmin) {
        // a ramp: also below its slope (g <= 0 along the ray: g0 + g1 t)
        const r = b.ramp, oc = r.z ? o.z : o.x, dc = r.z ? d.z : d.x;
        const g0 = o.y - b.minY - r.k * (r.s > 0 ? oc - r.a0 : r.a1 - oc), g1 = d.y - r.k * r.s * dc;
        if (Math.abs(g1) < 1e-9) { if (g0 > 0) continue; }
        else if (g1 > 0) tmax = Math.min(tmax, -g0 / g1);
        else tmin = Math.max(tmin, -g0 / g1);
      }
      if (tmax >= tmin && tmin > 0 && tmin < best) best = tmin;
    }
    return best;
  },
  /** as raycast, for a shot's mark (effects.js bulletHole): the distance along d (normalised) to the first collider
      or the ground within maxDist, its face's outward normal into n; -1 for nothing. hitCol: which collider (null: the
      ground; a part that isn't Anchored has its body: physics.js) */
  hitCol: null,
  surface(o, d, maxDist, n) {
    let best = maxDist, hit = false;
    this.hitCol = null;
    if (d.y < -1e-6 && o.y > 0) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit = true; n.set(0, 1, 0); } }
    const ex = o.x + d.x * maxDist, ez = o.z + d.z * maxDist;
    const list = this.query(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), this._rq);
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.o) {           // (at an angle: its own face's normal)
        const sn = this._sn, t = this.obbRay(b, o, d, sn);
        if (t > 0 && t < best) { best = t; hit = true; this.hitCol = b; n.set(sn.x, sn.y, sn.z); }
        continue;
      }
      let t1 = (b.minX - o.x) * ix, t2 = (b.maxX - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), ax = 0, e;
      t1 = (b.minY - o.y) * iy; t2 = (b.maxY - o.y) * iy;
      e = Math.min(t1, t2); if (e > tmin) { tmin = e; ax = 1; } tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.minZ - o.z) * iz; t2 = (b.maxZ - o.z) * iz;
      e = Math.min(t1, t2); if (e > tmin) { tmin = e; ax = 2; } tmax = Math.min(tmax, Math.max(t1, t2));
      const r = b.ramp;
      if (r && tmax >= tmin) {
        const oc = r.z ? o.z : o.x, dc = r.z ? d.z : d.x;
        const g0 = o.y - b.minY - r.k * (r.s > 0 ? oc - r.a0 : r.a1 - oc), g1 = d.y - r.k * r.s * dc;
        if (Math.abs(g1) < 1e-9) { if (g0 > 0) continue; }
        else if (g1 > 0) tmax = Math.min(tmax, -g0 / g1);
        else { e = -g0 / g1; if (e > tmin) { tmin = e; ax = 3; } }
      }
      if (tmax >= tmin && tmin > 0 && tmin < best) {
        best = tmin; hit = true; this.hitCol = b;
        if (ax === 0) n.set(-Math.sign(d.x), 0, 0);
        else if (ax === 1) n.set(0, -Math.sign(d.y), 0);
        else if (ax === 2) n.set(0, 0, -Math.sign(d.z));
        else { const k = r.k * (r.s > 0 ? 1 : -1); if (r.z) n.set(0, 1, -k); else n.set(-k, 1, 0); n.normalize(); }
      }
    }
    return hit ? best : -1;
  },
  _rq: [],
  _sq: [],
  _pq: [],
  _sn: { x: 0, y: 0, z: 0 },

  /** is a character-sized box (radius r, height h, feet at y) free of colliders? */
  boxFree(x, y, z, r, h) {
    const list = this.query(x - r, z - r, x + r, z + r, this._pq);
    for (const b of list) {
      if (b.o) { if (this.obbOver(b, x, y, z, r, h)) return false; continue; }
      if (x + r > b.minX && x - r < b.maxX && y + h > b.minY && y < this.topAt(b, x, z) && z + r > b.minZ && z - r < b.maxZ) return false;
    }
    return true;
  },

  /** axis-separated collision step for a character (pos = feet). A part at an angle (the Map Studio's) takes the same steps:
      stood on by its top under the middle as a ramp is, stepped up onto, landed on; where a box pushes you back along the
      axis you moved, it pushes you out sideways the shortest way (obbPush), so you slide along it */
  stepCharacter(a, dt) {
    const r = PLAYER_RADIUS, h = a.height, maxStep = 0.56;
    const list = this.query(a.pos.x - r - 2, a.pos.z - r - 2, a.pos.x + r + 2, a.pos.z + r + 2, this._pq);
    // (a ramp's top is its slope under the character's centre: walking up it is a run of tiny steps,
    // its sides and high end block like walls. An angled part's the same: World.obbOver)
    const over = (px, py, pz, rr, hh, b) => (b.o ? this.obbOver(b, px, py, pz, rr, hh)
      : px + rr > b.minX && px - rr < b.maxX && py + hh > b.minY && py < (b.ramp ? this.rampTop(b, px, pz) : b.maxY) && pz + rr > b.minZ && pz - rr < b.maxZ);
    // X then Z with step-up
    for (const axis of ['x', 'z']) {
      const from = a.pos[axis];
      a.pos[axis] += a.vel[axis] * dt;
      // how high a step this move can go up onto c: a step, and on a ramp as far up its slope as the
      // move went along it (fast, at a low frame rate, that's more than a step)
      const moved = Math.abs(a.pos[axis] - from);
      const reach = c => maxStep + (c.ramp && c.ramp.z === (axis === 'z') ? c.ramp.k * moved : 0) + (c.o ? this.obbRise(c, a.pos.x, a.pos.z, axis) * moved : 0);
      for (const b of list) {
        if (!over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, b)) continue;
        if (a.grounded || b.ramp || (b.o && this.obbSlope(b, a.pos.x, a.pos.z))) {
          // up onto the highest of what's in the way, if all of it is within a step. (At the top of a
          // ramp, the ramp and the floor it leads onto are both in the way. Stepping onto the ramp's
          // slope alone, the floor's edge was in the way of the body, the step was refused, and the
          // ramp pushed back like a wall from its far end: thrown back down the whole ramp.) A step
          // off a slope counts from the slope's height here, where this move takes the feet. (An angled
          // part with nothing here to stand on, or too steep: in the way, no step)
          let base = a.pos.y, top = -Infinity;
          for (const c of list) {
            if (!(c.ramp || c.o) || !over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, c)) continue;
            const t = this.topAt(c, a.pos.x, a.pos.z, r);
            if (t - a.pos.y <= reach(c) && t > base) base = t;
          }
          for (const c of list) {
            if (!over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, c)) continue;
            const t = this.topAt(c, a.pos.x, a.pos.z, r);
            if (t === -Infinity || (c.ramp || c.o ? t - a.pos.y > reach(c) : t - base > maxStep)) { top = -Infinity; break; }
            if (t > top) top = t;
          }
          if (top > a.pos.y) {
            let clear = true;
            for (const c of list) { if (over(a.pos.x, top + 0.01, a.pos.z, r, h, c)) { clear = false; break; } }
            if (clear) { a.snapDY += top - a.pos.y; a.pos.y = top; continue; }
          }
        }
        // (at an angle: out of it sideways, the shortest way, not back along this move)
        if (b.o) { this.obbPush(a, b, r, h, list); continue; }
        const minK = axis === 'x' ? b.minX : b.minZ, maxK = axis === 'x' ? b.maxX : b.maxZ;
        if (!b.ramp && from + r > minK && from - r < maxK) { this.boxOut(a, b, r); continue; }          // (in it before this move)
        if (a.vel[axis] > 0) a.pos[axis] = minK - r - 0.0005;
        else if (a.vel[axis] < 0) a.pos[axis] = maxK + r + 0.0005;
        else {
          const p = a.pos[axis];
          a.pos[axis] = Math.abs(p + r - minK) < Math.abs(maxK - (p - r)) ? minK - r - 0.0005 : maxK + r + 0.0005;
        }
        // a ramp's box is its whole length: pushed out of it the way it rises, its far end can be the
        // whole ramp behind. Stopped where this move began instead (on the slope)
        if (b.ramp && b.ramp.z === (axis === 'z')) a.pos[axis] = a.vel[axis] > 0 ? Math.max(a.pos[axis], from) : a.vel[axis] < 0 ? Math.min(a.pos[axis], from) : from;
        a.vel[axis] = 0;
        a.hitWall = true;
      }
    }
    // Y
    a.vel.y += GRAVITY * Rules.grav * dt;
    if (a.vel.y < -60) a.vel.y = -60;
    const yPrev = a.pos.y;
    a.pos.y += a.vel.y * dt;
    const wasGrounded = a.grounded;
    a.grounded = false;
    if (a.pos.y <= 0) { a.pos.y = 0; if (a.vel.y < 0) a.landSpeed = -a.vel.y; a.vel.y = 0; a.grounded = true; }
    let beside = false, inside = null;
    for (const b of list) {
      if (!over(a.pos.x, a.pos.y, a.pos.z, r - 0.01, h, b)) continue;
      if (b.o) { if (this.obbVertical(a, b, r - 0.01, h, yPrev)) beside = true; continue; }     // (landed on, the head on it, or beside it)
      const top = this.topAt(b, a.pos.x, a.pos.z);
      if (b.ramp && a.vel.y > 0) { a.pos.y = top; continue; }         // jumping up a slope: ride over it
      // (its top well over where the feet were, its underside under the body's middle: not landed on nor the head on it. In it
      // from the side, and out that way, not up on top of the wall)
      if (!b.ramp && (a.vel.y <= 0 ? top > yPrev + maxStep : b.minY < yPrev + h * 0.5)) { inside = b; continue; }
      if (a.vel.y <= 0) { a.pos.y = top; if (a.vel.y < 0) a.landSpeed = -a.vel.y; a.vel.y = 0; a.grounded = true; }
      else { a.pos.y = b.minY - h - 0.001; a.vel.y = 0; }
    }
    // (beside an angled part after the fall or the jump: a face too steep to stand on slid down, its edge: out sideways)
    if (beside) for (const b of list) if (b.o && over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, b)) this.obbPush(a, b, r, h, list);
    if (inside && over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, inside)) this.boxOut(a, inside, r);
    // stick to ground when walking down small steps (and down ramps)
    if (!a.grounded && wasGrounded && a.vel.y <= 0 && a.vel.y > -8) {
      let best = -1;
      for (const b of list) {
        let top;
        if (b.o) top = this.obbTop(b, a.pos.x, a.pos.z, r);
        else {
          if (!(a.pos.x + r > b.minX && a.pos.x - r < b.maxX && a.pos.z + r > b.minZ && a.pos.z - r < b.maxZ)) continue;
          top = this.topAt(b, a.pos.x, a.pos.z);
        }
        if (top <= a.pos.y && a.pos.y - top < 0.6 && top > best) best = top;
      }
      if (best >= 0) { a.snapDY += best - a.pos.y; a.pos.y = best; a.vel.y = 0; a.grounded = true; }
    }
    if (!this.bounds) return;
    const lx = this.bounds.x - r, lz = this.bounds.z - r;
    if (a.pos.x < -lx) { a.pos.x = -lx; a.vel.x = 0; }
    if (a.pos.x > lx) { a.pos.x = lx; a.vel.x = 0; }
    if (a.pos.z < -lz) { a.pos.z = -lz; a.vel.z = 0; }
    if (a.pos.z > lz) { a.pos.z = lz; a.vel.z = 0; }
  },

  /** keep the sun's shadow box over what's on screen: pushed out ahead of the camera
      so far-away shadows in view still draw */
  updateSun(focus, dt) {
    const s = this.sun;
    const r = this.shadowR || 80, texel = (2 * r) / (s.shadow.mapSize.x || 1024), D = this.sunDir;
    const fwd = this._sunFwd || (this._sunFwd = new THREE.Vector3());
    this.camera.getWorldDirection(fwd); fwd.y = 0;
    if (fwd.lengthSq() > 1e-4) fwd.normalize().multiplyScalar(r * 0.6);
    // (moved a whole texel at a time across the shadow picture itself, so the shadows' edges stay still as you walk)
    const T = s.target.position.set(focus.x + fwd.x, 0, focus.z + fwd.z), X = this._sunX || (this._sunX = new THREE.Vector3()), Y = this._sunY || (this._sunY = new THREE.Vector3());
    X.set(D.z, 0, -D.x); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); Y.crossVectors(D, X);
    const a = T.dot(X), b = T.dot(Y);
    T.addScaledVector(X, Math.round(a / texel) * texel - a).addScaledVector(Y, Math.round(b / texel) * texel - b);
    s.position.copy(T).addScaledVector(D, 60 + r);
    s.target.updateMatrixWorld();
    Lighting.update(dt);
    // (an open map's ground: under the camera, moved a whole tile at a time so its grain stays put)
    const gr = this.ground;
    if (gr && gr.userData.follow) { gr.position.x = Math.round(this.camera.position.x); gr.position.z = Math.round(this.camera.position.z); gr.updateMatrix(); }
    // (Force Field material: its net drifts)
    const ff = MatLib.cache.field;
    if (ff && ff.map) { ff.map.offset.x = (ff.map.offset.x + (dt || 0) * 0.021) % 1; ff.map.offset.y = (ff.map.offset.y + (dt || 0) * 0.034) % 1; }
    // first-person arms: darken them when the camera stands in the world's shadow
    this.vmLitT -= dt || 0;
    if (this.vmLitT <= 0) {
      this.vmLitT = 0.08;
      this.vmLitTarget = Lighting.shadows !== false && this.raycast(this.camera.position, this.sunDir, 120) < 119 ? 0.18 : 1;
    }
    this.vmLit = damp(this.vmLit, this.vmLitTarget === undefined ? 1 : this.vmLitTarget, 10, dt || 0.016);
    this.vmSun.intensity = this.sun.intensity * this.vmLit;
  },

  /** point the arms' sun the same way as the world sun, seen from the camera */
  aimVmSun(camQuatInv) {
    const L = this.vmSun;
    L.target.position.set(0.15, -0.45, -1.0);
    L.position.copy(this.sunDir).applyQuaternion(camQuatInv).multiplyScalar(6).add(L.target.position);
    L.target.updateMatrixWorld();
  },

  render(showVM) {
    const r = this.renderer;
    this.lastVM = showVM;
    r.info.autoReset = false;
    r.info.reset();
    if ((this.soft.want || PostFX.depth) && this.soft.ok) this.depthPass();
    else this.soft.u.softOn.value = 0;
    this.soft.want = false;
    Lighting.begin(this.camera);
    if (PostFX.on) PostFX.render(showVM);          // (the map has a BloomEffect, a BlurEffect...: postfx.js)
    else {
      r.clear();
      r.render(this.scene, this.camera);
      if (showVM) {
        r.clearDepth();
        r.render(this.vmScene, this.vmCamera);
      }
    }
    Lighting.end();
  }
};
