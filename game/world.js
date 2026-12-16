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

/** the Map Studio's own materials (studio.js; their pictures: World.makeMatTexture) and how many units one picture
    covers on a face of a part made of it, as the panels' (tile) */
const MAT_NEW = ['wood', 'brick', 'metal', 'concrete', 'grass', 'sand'];
const MAT_UV = { tile: 0.125, wood: 0.25, brick: 0.25, metal: 0.25, concrete: 0.125, grass: 0.25, sand: 0.125 };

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
    // daylight: a sky/ground hemisphere fill, a warm sun with soft shadows, and a faint cool
    // bounce from the opposite side so shaded faces never go flat
    // fill kept low so shadows read dark; the sun carries the lit faces
    this.hemi = new THREE.HemisphereLight(0xd6e6ff, 0x8a8478, 0.5);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.bounce = new THREE.DirectionalLight(0xbfd2ff, 0.12);
    this.scene.add(this.bounce, this.bounce.target);
    // first-person arms render in their own scene (no wall clipping, own FOV) with the same
    // light, their own shadows, and the world's shadow when you stand in it
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.02, 10);
    this.vmHemi = new THREE.HemisphereLight(0xd6e6ff, 0x8a8478, 0.5);
    this.vmScene.add(this.vmHemi);
    this.vmSun = new THREE.DirectionalLight(0xfff0d8, 2.2);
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
    const smooth = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tile = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tileTex });
    const neon = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    // (the Map Studio's materials, their ask 2026-12-16: "the texture of the map": makeMatTexture)
    this.matTex = {};
    for (const k of MAT_NEW) this.matTex[k] = this.makeMatTexture(k);
    this.mats = {
      tile,
      stud: new THREE.MeshLambertMaterial({ vertexColors: true, map: this.grainTex }),
      smooth,
      ceil: smooth,               // roof slabs: cast no shadow, so the sun still lights the floor (and its shadows) under them (but the lobby's: meshesFor)
      neon,
      ceilLight: neon,            // lights on a ceiling: glow like neon, and cast no shadow, like the roof they hang from
      glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false })
    };
    for (const k of MAT_NEW) this.mats[k] = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.matTex[k] });
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    this.resize();
  },

  pixelRatio() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    let r = Math.min(devicePixelRatio || 1, q.ratio);
    if (q.px) r = Math.min(r, Math.max(1, Math.sqrt(q.px / Math.max(1, innerWidth * innerHeight))));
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
      this.renderer.setSize(innerWidth, innerHeight);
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
      // lighting"). Lit faces don't need more: three.js draws the far sides of things into the shadow map
      s.bias = -0.01 / (s.camera.far - s.camera.near);
      s.camera.updateProjectionMatrix();
    }
    this.camera.far = q.far;
    this.camera.updateProjectionMatrix();
    this.scene.environment = this.vmScene.environment = q.env ? this.envTex : null;
    // materials must recompile when shadows toggle
    this.scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); } });
    this.resize();
  },

  resize() {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(this.pixelRatio());          // (its pixel budget depends on the window's size)
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = this.vmCamera.aspect = innerWidth / innerHeight;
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

  /** a Map Studio material's picture (their ask, 2026-12-16: "the texture of the map"): light grey, so the part's
      colour tints it as it does a Roblox material, laid in world space (MAT_UV: how many units one covers) */
  makeMatTexture(kind) {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    let seed = 13 + kind.charCodeAt(0) * 31 + kind.length;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const grey = (v, a) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
    const dots = (n, lo, hi, a, s0, s1) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(rnd() < 0.5 ? lo : hi, a); const s = s0 + rnd() * (s1 - s0); g.fillRect(rnd() * S, rnd() * S, s, s); } };
    g.fillStyle = grey(240, 1); g.fillRect(0, 0, S, S);
    if (kind === 'wood') {
      // four planks, each its own shade, with wavy grain, a seam along them and an end across
      for (let i = 0; i < 4; i++) {
        const y = i * S / 4;
        g.fillStyle = grey(226 + rnd() * 26, 1); g.fillRect(0, y, S, S / 4);
        for (let k = 0; k < 16; k++) {
          g.strokeStyle = grey(150, 0.08 + rnd() * 0.14); g.lineWidth = 0.8 + rnd() * 1.6;
          const yy = y + 4 + rnd() * (S / 4 - 8), ph = rnd() * 6;
          g.beginPath(); g.moveTo(0, yy);
          for (let x = 8; x <= S; x += 8) g.lineTo(x, yy + Math.sin(x * 0.025 + ph) * 2.2);
          g.stroke();
        }
        g.fillStyle = grey(95, 0.5); g.fillRect(0, y, S, 2);
        g.fillRect(Math.floor(rnd() * (S - 40)) + 20, y, 2, S / 4);
      }
    } else if (kind === 'brick') {
      g.fillStyle = grey(196, 1); g.fillRect(0, 0, S, S);              // (the mortar)
      const rows = 8, bh = S / rows, bw = S / 4;
      for (let r = 0; r < rows; r++) for (let i = -1; i < 5; i++) {
        const x = i * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
        g.fillStyle = grey(222 + rnd() * 30, 1); g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
        g.fillStyle = grey(255, 0.35); g.fillRect(x + 3, y + 3, bw - 6, 2);
        g.fillStyle = grey(120, 0.18); g.fillRect(x + 3, y + bh - 5, bw - 6, 2);
      }
      dots(2500, 150, 255, 0.18, 1, 2.5);
    } else if (kind === 'metal') {
      // diamond plate on brushed steel
      g.fillStyle = grey(224, 1); g.fillRect(0, 0, S, S);
      for (let i = 0; i < 260; i++) { g.fillStyle = grey(rnd() < 0.5 ? 196 : 250, 0.45); g.fillRect(0, rnd() * S, S, 1); }
      const n = 8, d = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.save(); g.translate((i + 0.5) * d, (j + 0.5) * d); g.rotate((i + j) % 2 ? 0.75 : -0.75);
        g.fillStyle = grey(140, 0.4); g.fillRect(-d * 0.3, 1.5, d * 0.6, 3);
        g.fillStyle = grey(255, 0.9); g.fillRect(-d * 0.3, -2.5, d * 0.6, 4);
        g.restore();
      }
    } else if (kind === 'concrete') {
      dots(9000, 175, 255, 0.22, 1, 3);
      for (let i = 0; i < 6; i++) { g.fillStyle = grey(200, 0.25); g.beginPath(); g.arc(rnd() * S, rnd() * S, 2 + rnd() * 4, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = grey(150, 0.3); g.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        let x = rnd() * S, y = rnd() * S;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 7; k++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.5) * 30; g.lineTo(x, y); }
        g.stroke();
      }
    } else if (kind === 'grass') {
      g.fillStyle = grey(222, 1); g.fillRect(0, 0, S, S);
      for (let i = 0; i < 5200; i++) {
        const x = rnd() * S, y = rnd() * S, h = 3 + rnd() * 6, lean = (rnd() - 0.5) * 4;
        g.strokeStyle = grey(rnd() < 0.55 ? 255 : 165, 0.35 + rnd() * 0.3); g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - h); g.stroke();
      }
    } else if (kind === 'sand') {
      dots(12000, 200, 255, 0.3, 1, 2);
      g.strokeStyle = grey(190, 0.18); g.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const y0 = (i + rnd() * 0.5) * S / 10;
        g.beginPath(); g.moveTo(0, y0);
        for (let x = 8; x <= S; x += 8) g.lineTo(x, y0 + Math.sin(x / S * Math.PI * 2 * 2 + i) * 4);
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  },

  /** Sky dome drawn by a shader: zenith-to-horizon gradient, a sun with a soft glow and
      drifting cumulus clouds from layered noise (no texture, so nothing stretches). */
  makeSky(top, horizon, clouds) {
    const lin = c => new THREE.Color(c).convertSRGBToLinear();
    if (!this.sky) {
      this.skyU = {
        uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
        uSun: { value: new THREE.Vector3() }, uTime: { value: 0 }, uClouds: { value: 1 }
      };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vDir;
          void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGround; uniform vec3 uSun; uniform float uTime; uniform float uClouds;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
          float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
            col = mix(col, uGround, smoothstep(0.0, -0.2, h));
            float sd = max(dot(d, normalize(uSun)), 0.0);
            col += vec3(1.0, 0.9, 0.7) * pow(sd, 6.0) * 0.12;
            col += vec3(1.0, 0.95, 0.85) * pow(sd, 120.0) * 0.8;
            col = mix(col, vec3(1.0, 0.98, 0.92) * 1.6, smoothstep(0.9982, 0.9992, sd));
            if (h > 0.0 && uClouds > 0.0) {
              vec2 uv = d.xz / (h + 0.18) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
              float base = fbm(uv * 1.3);
              float detail = fbm(uv * 4.2 + 3.1);
              float dens = base * 0.8 + detail * 0.3;
              float m = smoothstep(0.55, 0.75, dens) * smoothstep(0.03, 0.25, h) * uClouds;
              float lit = clamp(0.55 + (dens - 0.55) * 1.6 + pow(sd, 3.0) * 0.35, 0.0, 1.0);
              vec3 cc = mix(vec3(0.62, 0.68, 0.78), vec3(1.05, 1.04, 1.02), lit);
              col = mix(col, cc, m * 0.95);
            }
            gl_FragColor = vec4(col, 1.0);
            #include <encodings_fragment>
          }`
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
      this.sky.renderOrder = -10;
      this.sky.frustumCulled = false;
      this.scene.add(this.sky);
    }
    this.skyU.uTop.value.copy(lin(top));
    this.skyU.uHor.value.copy(lin(horizon));
    this.skyU.uGround.value.copy(lin(horizon)).multiplyScalar(0.85);
    this.skyU.uSun.value.copy(this.sunDir);
    this.skyU.uClouds.value = clouds ? 1 : 0;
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
  },

  /** def: {boxes:[[x,y,z,sx,sy,sz,color,kind,collide]], sky, ground, size, ...} */
  load(def) {
    this.clearMap();
    this.def = def;
    this.bounds = { x: def.size[0] / 2, z: def.size[1] / 2 };
    const th = def.theme || {};
    this.scene.fog = new THREE.Fog(new THREE.Color(th.fog || th.skyHorizon || '#d6ecff'), th.fogNear || 80, th.fogFar || 210);
    if (th.sunDir) this.sunDir.set(...th.sunDir).normalize();
    this.hemi.color.set(th.hemiSky || 0xd6e6ff);
    this.hemi.groundColor.set(th.hemiGround || 0xa89f92);
    // less fill and a little more sun than before: shade reads darker against the lit faces
    // (it used to be nearly as bright, so everything looked washed out)
    this.hemi.intensity = th.hemi || 0.55;
    this.sun.intensity = th.sun || 2.0;
    this.vmHemi.color.copy(this.hemi.color); this.vmHemi.groundColor.copy(this.hemi.groundColor); this.vmHemi.intensity = this.hemi.intensity;
    this.makeSky(th.skyTop || '#5aa7ff', th.skyHorizon || '#d6ecff', th.clouds !== false);
    // baseplate
    const gsize = Math.max(def.size[0], def.size[1]) + 260;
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
    this.setBoxes(def.boxes, !!th.roofShadow);
    if (def.extras) def.extras(this.mapGroup);
    this.softTag(this.mapGroup);
  },

  /** the map's boxes (and ramps: a 10th entry, the side they rise toward): their colliders and merged meshes, built
      again. load's, and the Map Studio's after every change (studio.js): the sky, the ground and the rest stay */
  setBoxes(boxes, roofShadow) {
    for (const m of this.boxMeshes || []) { this.mapGroup.remove(m); m.geometry.dispose(); }
    this.colliders = []; this.grid.clear(); this.skins = []; this.skinGrid.clear();
    for (const b of boxes) {
      const [x, y, z, sx, sy, sz, , kind, collide, shape] = b;
      if (collide !== false && kind !== 'neon' && kind !== 'ceilLight') this.addCollider(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2, null, shape);
      else if (collide === false && !shape && sy <= 0.2) this.addSkin(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2);
    }
    this.boxMeshes = this.meshesFor(boxes, roofShadow);
    for (const m of this.boxMeshes) this.mapGroup.add(m);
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
    // (the lights seen by it too: the same lights both times, or every lit material would be checked over again each frame)
    for (const l of [this.hemi, this.sun, this.bounce]) l.layers.enable(1);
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
  meshesFor(boxes, roofShadow) {
    const buckets = { tile: [], stud: [], smooth: [], ceil: [], neon: [], ceilLight: [], glass: [] }, out = [];
    for (const k of MAT_NEW) buckets[k] = [];
    const cuts = this.zCuts(boxes);
    boxes.forEach((b, i) => this.pushBox(buckets, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7] || 'stud', b[9], cuts[i]));
    for (const k in buckets) {
      if (!buckets[k].length) continue;
      const mesh = new THREE.Mesh(this.buildGeometry(buckets[k]), this.mats[k]);
      mesh.userData.kind = k;
      // everything casts a shadow but glass (you see through it), roof slabs (but the lobby's) and the lights on them
      mesh.castShadow = k !== 'glass' && (k !== 'ceil' || !!roofShadow) && k !== 'ceilLight';
      mesh.receiveShadow = k !== 'neon' && k !== 'ceilLight';
      mesh.matrixAutoUpdate = false;
      out.push(mesh);
    }
    return out;
  },

  /** a ramp: a wedge rising toward `shape` ('+x', '-x', '+z' or '-z'), built rising toward +x and turned */
  pushRamp(buckets, x, y, z, sx, sy, sz, col, kind, shape) {
    const alongZ = shape[1] === 'z', neg = shape[0] === '-';
    const hl = (alongZ ? sz : sx) / 2, hw = (alongZ ? sx : sz) / 2, hy = sy / 2;
    const turn = alongZ ? (neg ? p => [p[2], p[1], -p[0]] : p => [-p[2], p[1], p[0]]) : (neg ? p => [-p[0], p[1], -p[2]] : p => p);
    const A = [-hl, -hy, -hw], B = [-hl, -hy, hw], C = [hl, -hy, -hw], D = [hl, -hy, hw], E = [hl, hy, -hw], F = [hl, hy, hw];
    const len = Math.hypot(2 * hl, 2 * hy);
    const faces = [[[0, -1, 0], [A, C, D, B], 0.72, false], [[1, 0, 0], [D, C, E, F], 0.9, false],
      [[-2 * hy / len, 2 * hl / len, 0], [B, F, E, A], 1.0, true], [[0, 0, 1], [B, D, F, B], 0.95, false], [[0, 0, -1], [C, A, A, E], 0.95, false]];
    for (const [n, vs, shade, top] of faces) {
      const target = kind === 'stud' ? (top ? buckets.stud : buckets.smooth) : buckets[kind] || buckets.smooth;
      target.push({ n: turn(n), v: vs.map(p => { const q = turn(p); return [q[0] + x, q[1] + y, q[2] + z]; }),
        c: [col.r * shade, col.g * shade, col.b * shade], top, tile: MAT_UV[kind] || 0 });
    }
  },

  /** Z-fighting (their report, 2026-12-08). Two faces at (nearly) the same depth flicker, so for
      each face of each box this finds where another box would draw over it:
      - a box sitting on it whose own face is only just in front (stacked floors 0.01-0.05 apart, a
        light strip laid on a floor, a pad's layers): that part of the lower face is hidden anyway;
      - a box whose face lies in the same plane, facing the same way (walls overlapping at a
        corner, a light strip flush with a lintel): the later box in the list keeps its face.
      Returns per box: undefined (drawn whole) or, per face (pushBox's order), the pieces left as
      [lo, hi, lo, hi] on the face's two other axes (lower axis first). Ramps aren't cut and don't
      cut (a wedge isn't a box); glass doesn't cut (you see through it). */
  zCuts(boxes) {
    const TOL = 0.002, NEAR = 0.1, AX = [1, 1, 0, 0, 2, 2];
    const bx = boxes.map(b => ({ lo: [b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2], hi: [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2],
      ramp: !!b[9], solid: !b[9] && b[7] !== 'glass' }));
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
      if (A.ramp) return undefined;
      let res;
      for (let f = 0; f < 6; f++) {
        const a = AX[f], out = f % 2 === 0, i = a === 0 ? 1 : 0, j = a === 2 ? 1 : 2;
        const p = out ? A.hi[a] : -A.lo[a];          // the face, measured outward
        let rects = null;
        for (let ib = 0; ib < bx.length; ib++) {
          const B = bx[ib];
          if (ib === ia || !B.solid) continue;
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

  pushBox(buckets, x, y, z, sx, sy, sz, color, kind, shape, cuts) {
    const col = new THREE.Color(color);
    if (shape) { this.pushRamp(buckets, x, y, z, sx, sy, sz, col, kind, shape); return; }
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    // faces: [normal, 4 corners] (ccw seen from outside)
    const F = [
      [[0, 1, 0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]],
      [[0, -1, 0], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]],
      [[1, 0, 0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]],
      [[-1, 0, 0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]],
      [[0, 0, 1], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]],
      [[0, 0, -1], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]]
    ];
    for (let f = 0; f < 6; f++) {
      const top = f === 0, pieces = cuts && cuts[f];
      if (pieces && !pieces.length) continue;          // all of it under other boxes (zCuts)
      const target = kind === 'stud' ? (top ? buckets.stud : buckets.smooth) : buckets[kind] || buckets.smooth;
      // subtle side shading baked into colour (cheap fake AO at the bottom; a ceiling's underside
      // is what you see of it, so it stays light)
      const shade = f === 1 ? (kind === 'ceil' ? 1.0 : 0.72) : (top ? 1.0 : (f < 4 ? 0.9 : 0.95));
      const c = [col.r * shade, col.g * shade, col.b * shade], tile = MAT_UV[kind] || 0;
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
        nor.set(q.n, i * 12 + k * 3);
        colr.set(q.c, i * 12 + k * 3);
        if (q.tile) {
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
    const c = this.cell;
    for (let gx = Math.floor(minX / c); gx <= Math.floor(maxX / c); gx++) {
      for (let gz = Math.floor(minZ / c); gz <= Math.floor(maxZ / c); gz++) {
        const key = gx * 4096 + gz;
        let list = this.grid.get(key);
        if (!list) { list = []; this.grid.set(key, list); }
        list.push(b);
      }
    }
    return b;
  },

  /** a thin drawn box nothing collides with (a floor's tile slab over the ground, a stripe on it): kept only so a
      shot's mark lies on it, not on the collider under it (skinTop) */
  addSkin(minX, minY, minZ, maxX, maxY, maxZ) {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, s: 0 };
    this.skins.push(b);
    const c = this.cell;
    for (let gx = Math.floor(minX / c); gx <= Math.floor(maxX / c); gx++) {
      for (let gz = Math.floor(minZ / c); gz <= Math.floor(maxZ / c); gz++) {
        const key = gx * 4096 + gz;
        let list = this.skinGrid.get(key);
        if (!list) { list = []; this.skinGrid.set(key, list); }
        list.push(b);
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
  /** the top of a collider over (x, z): its flat top, or a ramp's slope there */
  topAt(b, x, z) { return b.ramp ? this.rampTop(b, x, z) : b.maxY; },
  /** feet at (x, y, z) standing on a ramp's slope: how much it rises a unit along x and along z there (out.x,
      out.z); nothing on the flat, past a ramp's ends, or on something else (a slide's pull down it: Agent.update) */
  slopeAt(x, y, z, out) {
    out.x = 0; out.z = 0;
    const list = this.query(x, z, x, z, this._sl);
    for (const b of list) {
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
    if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 400) { for (const b of (all || this.colliders)) out.push(b); return out; }
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = g.get(gx * 4096 + gz);
        if (!list) continue;
        for (const b of list) { if (b.s !== st) { b.s = st; out.push(b); } }
      }
    }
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
      or the ground within maxDist, its face's outward normal into n; -1 for nothing */
  surface(o, d, maxDist, n) {
    let best = maxDist, hit = false;
    if (d.y < -1e-6 && o.y > 0) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit = true; n.set(0, 1, 0); } }
    const ex = o.x + d.x * maxDist, ez = o.z + d.z * maxDist;
    const list = this.query(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), this._rq);
    const ix = Math.abs(d.x) > 1e-9 ? 1 / d.x : 1e12, iy = Math.abs(d.y) > 1e-9 ? 1 / d.y : 1e12, iz = Math.abs(d.z) > 1e-9 ? 1 / d.z : 1e12;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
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
        best = tmin; hit = true;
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

  /** is a character-sized box (radius r, height h, feet at y) free of colliders? */
  boxFree(x, y, z, r, h) {
    const list = this.query(x - r, z - r, x + r, z + r, this._pq);
    for (const b of list) {
      if (x + r > b.minX && x - r < b.maxX && y + h > b.minY && y < this.topAt(b, x, z) && z + r > b.minZ && z - r < b.maxZ) return false;
    }
    return true;
  },

  /** axis-separated collision step for a character (pos = feet). */
  stepCharacter(a, dt) {
    const r = PLAYER_RADIUS, h = a.height, maxStep = 0.56;
    const list = this.query(a.pos.x - r - 2, a.pos.z - r - 2, a.pos.x + r + 2, a.pos.z + r + 2, this._pq);
    // (a ramp's top is its slope under the character's centre: walking up it is a run of tiny steps,
    // its sides and high end block like walls)
    const over = (px, py, pz, rr, hh, b) => px + rr > b.minX && px - rr < b.maxX && py + hh > b.minY && py < (b.ramp ? this.rampTop(b, px, pz) : b.maxY) && pz + rr > b.minZ && pz - rr < b.maxZ;
    // X then Z with step-up
    for (const axis of ['x', 'z']) {
      const from = a.pos[axis];
      a.pos[axis] += a.vel[axis] * dt;
      // how high a step this move can go up onto c: a step, and on a ramp as far up its slope as the
      // move went along it (fast, at a low frame rate, that's more than a step)
      const moved = Math.abs(a.pos[axis] - from);
      const reach = c => maxStep + (c.ramp && c.ramp.z === (axis === 'z') ? c.ramp.k * moved : 0);
      for (const b of list) {
        if (!over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, b)) continue;
        if (a.grounded || b.ramp) {
          // up onto the highest of what's in the way, if all of it is within a step. (At the top of a
          // ramp, the ramp and the floor it leads onto are both in the way. Stepping onto the ramp's
          // slope alone, the floor's edge was in the way of the body, the step was refused, and the
          // ramp pushed back like a wall from its far end: thrown back down the whole ramp.) A step
          // off a slope counts from the slope's height here, where this move takes the feet
          let base = a.pos.y, top = -Infinity;
          for (const c of list) {
            if (!c.ramp || !over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, c)) continue;
            const t = this.rampTop(c, a.pos.x, a.pos.z);
            if (t - a.pos.y <= reach(c) && t > base) base = t;
          }
          for (const c of list) {
            if (!over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, c)) continue;
            const t = this.topAt(c, a.pos.x, a.pos.z);
            if (c.ramp ? t - a.pos.y > reach(c) : t - base > maxStep) { top = -Infinity; break; }
            if (t > top) top = t;
          }
          if (top > a.pos.y) {
            let clear = true;
            for (const c of list) { if (over(a.pos.x, top + 0.01, a.pos.z, r, h, c)) { clear = false; break; } }
            if (clear) { a.snapDY += top - a.pos.y; a.pos.y = top; continue; }
          }
        }
        const minK = axis === 'x' ? b.minX : b.minZ, maxK = axis === 'x' ? b.maxX : b.maxZ;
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
    a.vel.y += GRAVITY * dt;
    if (a.vel.y < -60) a.vel.y = -60;
    a.pos.y += a.vel.y * dt;
    const wasGrounded = a.grounded;
    a.grounded = false;
    if (a.pos.y <= 0) { a.pos.y = 0; if (a.vel.y < 0) a.landSpeed = -a.vel.y; a.vel.y = 0; a.grounded = true; }
    for (const b of list) {
      if (!over(a.pos.x, a.pos.y, a.pos.z, r - 0.01, h, b)) continue;
      const top = this.topAt(b, a.pos.x, a.pos.z);
      if (b.ramp && a.vel.y > 0) { a.pos.y = top; continue; }         // jumping up a slope: ride over it
      if (a.vel.y <= 0) { a.pos.y = top; if (a.vel.y < 0) a.landSpeed = -a.vel.y; a.vel.y = 0; a.grounded = true; }
      else { a.pos.y = b.minY - h - 0.001; a.vel.y = 0; }
    }
    // stick to ground when walking down small steps (and down ramps)
    if (!a.grounded && wasGrounded && a.vel.y <= 0 && a.vel.y > -8) {
      let best = -1;
      for (const b of list) {
        if (!(a.pos.x + r > b.minX && a.pos.x - r < b.maxX && a.pos.z + r > b.minZ && a.pos.z - r < b.maxZ)) continue;
        const top = this.topAt(b, a.pos.x, a.pos.z);
        if (top <= a.pos.y && a.pos.y - top < 0.6 && top > best) best = top;
      }
      if (best >= 0) { a.snapDY += best - a.pos.y; a.pos.y = best; a.vel.y = 0; a.grounded = true; }
    }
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
    const r = this.shadowR || 80, texel = (2 * r) / (s.shadow.mapSize.x || 1024);
    const fwd = this._sunFwd || (this._sunFwd = new THREE.Vector3());
    this.camera.getWorldDirection(fwd); fwd.y = 0;
    if (fwd.lengthSq() > 1e-4) fwd.normalize().multiplyScalar(r * 0.6);
    const fx = Math.round((focus.x + fwd.x) / texel) * texel, fz = Math.round((focus.z + fwd.z) / texel) * texel;
    s.target.position.set(fx, 0, fz);
    const h = 60 + r;
    s.position.set(fx + this.sunDir.x * h, this.sunDir.y * h, fz + this.sunDir.z * h);
    s.target.updateMatrixWorld();
    this.bounce.target.position.set(fx, 0, fz);
    this.bounce.position.set(fx - this.sunDir.x * 40, 25, fz - this.sunDir.z * 40);
    this.bounce.target.updateMatrixWorld();
    if (this.sky) { this.sky.position.copy(this.camera.position); this.skyU.uTime.value += dt || 0; }
    // first-person arms: darken them when the camera stands in the world's shadow
    this.vmLitT -= dt || 0;
    if (this.vmLitT <= 0) {
      this.vmLitT = 0.08;
      this.vmLitTarget = this.raycast(this.camera.position, this.sunDir, 120) < 119 ? 0.18 : 1;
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
    this.vmHemi.position.set(0, 1, 0).applyQuaternion(camQuatInv);
  },

  render(showVM) {
    const r = this.renderer;
    this.lastVM = showVM;
    r.info.autoReset = false;
    r.info.reset();
    if (this.soft.want && this.soft.ok) this.depthPass();
    else this.soft.u.softOn.value = 0;
    this.soft.want = false;
    r.clear();
    r.render(this.scene, this.camera);
    if (showVM) {
      r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
    }
  }
};
