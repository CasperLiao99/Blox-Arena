/* =====================================================================
   world.js — renderer, sky, lights, map builder (merged geometry),
   colliders, raycasts and the character collision step.
   ===================================================================== */
'use strict';

const QUALITY = {
  low:    { ratio: 0.75, shadows: false, shadowSize: 512,  shadowR: 40, aa: false, far: 160 },
  medium: { ratio: 1.0,  shadows: true,  shadowSize: 4096, shadowR: 72, aa: true,  far: 220 },
  high:   { ratio: 1.5,  shadows: true,  shadowSize: 4096, shadowR: 96, aa: true,  far: 260 }
};

const World = {
  renderer: null, scene: null, camera: null, vmScene: null, vmCamera: null,
  sun: null, hemi: null, vmSun: null, mapGroup: null, sky: null, ground: null,
  colliders: [], grid: new Map(), cell: 8, stamp: 1,
  def: null, bounds: { x: 40, z: 40 },
  sunDir: new THREE.Vector3(0.55, 0.78, 0.32).normalize(),

  init() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    const canvas = $('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance', stencil: false });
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
    this.sun.shadow.bias = -0.0005;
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
    this.studTex = this.makeStudTexture();
    this.tileTex = this.makeTileTexture();
    this.resScale = 1; this.ftAvg = 1 / 60; this.resT = 0;
    this.mats = {
      tile: new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tileTex }),
      stud: new THREE.MeshLambertMaterial({ vertexColors: true, map: this.studTex }),
      smooth: new THREE.MeshLambertMaterial({ vertexColors: true }),
      neon: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false })
    };
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    this.resize();
  },

  pixelRatio() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
    return Math.min(devicePixelRatio || 1, q.ratio) * (Settings.data.dynRes ? this.resScale : 1);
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
      if (FX.group) FX.group.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      this.renderer.compile(this.scene, this.camera);
      for (const o of hidden) o.visible = false;
      this.renderer.compile(this.vmScene, this.vmCamera);
    } catch (e) { /* not fatal */ }
  },

  applyQuality() {
    const q = QUALITY[Settings.data.quality] || QUALITY.medium;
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
      s.camera.updateProjectionMatrix();
    }
    this.camera.far = q.far;
    this.camera.updateProjectionMatrix();
    // materials must recompile when shadows toggle
    this.scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); } });
    this.resize();
  },

  resize() {
    if (!this.renderer) return;
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = this.vmCamera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.vmCamera.updateProjectionMatrix();
  },

  makeStudTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 64, 64);
    for (const cx of [16, 48]) for (const cy of [16, 48]) {
      g.beginPath(); g.arc(cx + 1.2, cy + 1.6, 9.5, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fill();
      g.beginPath(); g.arc(cx, cy, 9.5, 0, Math.PI * 2); g.fillStyle = '#f2f2f2'; g.fill();
      const gr = g.createLinearGradient(cx - 8, cy - 8, cx + 8, cy + 8);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.beginPath(); g.arc(cx, cy, 8, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  },

  /** clean light tile: thin seams every 2 units, slightly darker corners */
  makeTileTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    const gr = g.createLinearGradient(0, 0, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.035)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(40,50,70,0.16)';
    g.fillRect(0, 0, 128, 2); g.fillRect(0, 0, 2, 128);
    g.fillStyle = 'rgba(40,50,70,0.1)';
    g.fillRect(0, 126, 128, 2); g.fillRect(126, 0, 2, 128);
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
    const gtex = this.studTex.clone();
    gtex.needsUpdate = true;
    const ground = new THREE.Mesh(ggeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(th.ground || '#7cb368'), map: gtex }));
    ground.receiveShadow = true;
    this.mapGroup.add(ground);
    this.ground = ground;
    // merged boxes
    const buckets = { tile: [], stud: [], smooth: [], neon: [], glass: [] };
    for (const b of def.boxes) {
      const [x, y, z, sx, sy, sz, color, kind, collide] = b;
      const k = kind || 'stud';
      this.pushBox(buckets, x, y, z, sx, sy, sz, color, k);
      if (collide !== false && k !== 'neon') this.addCollider(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2);
    }
    for (const k in buckets) {
      const arr = buckets[k];
      if (!arr.length) continue;
      const geo = this.buildGeometry(arr);
      const mesh = new THREE.Mesh(geo, this.mats[k]);
      mesh.castShadow = k !== 'neon' && k !== 'glass';
      mesh.receiveShadow = k !== 'neon';
      mesh.matrixAutoUpdate = false;
      this.mapGroup.add(mesh);
    }
    if (def.extras) def.extras(this.mapGroup);
  },

  pushBox(buckets, x, y, z, sx, sy, sz, color, kind) {
    const col = new THREE.Color(color);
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
      const top = f === 0;
      const target = kind === 'stud' ? (top ? buckets.stud : buckets.smooth) : buckets[kind];
      // subtle side shading baked into colour (cheap fake AO at the bottom)
      const shade = f === 1 ? 0.72 : (top ? 1.0 : (f < 4 ? 0.9 : 0.95));
      target.push({ n: F[f][0], v: F[f][1].map(p => [p[0] + x, p[1] + y, p[2] + z]), c: [col.r * shade, col.g * shade, col.b * shade], top, tile: kind === 'tile' });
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
          // world-space tiles on every face, one tile per 2 units
          const u = q.n[1] !== 0 ? p[0] : (q.n[0] !== 0 ? p[2] : p[0]);
          const v = q.n[1] !== 0 ? p[2] : p[1];
          uv[i * 8 + k * 2] = u * 0.5; uv[i * 8 + k * 2 + 1] = v * 0.5;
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
  addCollider(minX, minY, minZ, maxX, maxY, maxZ, tag) {
    // thin posts (lamps, trunks) don't pull the 3rd-person camera in, so it doesn't jump around them
    const thin = (maxX - minX) < 0.9 && (maxZ - minZ) < 0.9;
    const b = { minX, minY, minZ, maxX, maxY, maxZ, s: 0, tag: tag || null, thin };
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

  /** candidate colliders overlapping an XZ rectangle (deduped) */
  query(minX, minZ, maxX, maxZ, out) {
    out.length = 0;
    const c = this.cell;
    const st = ++this.stamp;
    const gx0 = Math.floor(minX / c), gx1 = Math.floor(maxX / c), gz0 = Math.floor(minZ / c), gz1 = Math.floor(maxZ / c);
    if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 400) { for (const b of this.colliders) out.push(b); return out; }
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = this.grid.get(gx * 4096 + gz);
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
      if (tmax >= tmin && tmin > 0 && tmin < best) best = tmin;
    }
    return best;
  },
  _rq: [],
  _pq: [],

  /** is a character-sized box (radius r, height h, feet at y) free of colliders? */
  boxFree(x, y, z, r, h) {
    const list = this.query(x - r, z - r, x + r, z + r, this._pq);
    for (const b of list) {
      if (x + r > b.minX && x - r < b.maxX && y + h > b.minY && y < b.maxY && z + r > b.minZ && z - r < b.maxZ) return false;
    }
    return true;
  },

  /** axis-separated collision step for a character (pos = feet). */
  stepCharacter(a, dt) {
    const r = PLAYER_RADIUS, h = a.height, maxStep = 0.56;
    const list = this.query(a.pos.x - r - 2, a.pos.z - r - 2, a.pos.x + r + 2, a.pos.z + r + 2, this._pq);
    const over = (px, py, pz, rr, hh, b) => px + rr > b.minX && px - rr < b.maxX && py + hh > b.minY && py < b.maxY && pz + rr > b.minZ && pz - rr < b.maxZ;
    // X then Z with step-up
    for (const axis of ['x', 'z']) {
      a.pos[axis] += a.vel[axis] * dt;
      for (const b of list) {
        if (!over(a.pos.x, a.pos.y + 0.02, a.pos.z, r, h - 0.04, b)) continue;
        const stepH = b.maxY - a.pos.y;
        if (a.grounded && stepH > 0 && stepH <= maxStep) {
          let clear = true;
          for (const c of list) { if (over(a.pos.x, b.maxY + 0.01, a.pos.z, r, h, c)) { clear = false; break; } }
          if (clear) { a.snapDY += b.maxY - a.pos.y; a.pos.y = b.maxY; continue; }
        }
        const minK = axis === 'x' ? b.minX : b.minZ, maxK = axis === 'x' ? b.maxX : b.maxZ;
        if (a.vel[axis] > 0) a.pos[axis] = minK - r - 0.0005;
        else if (a.vel[axis] < 0) a.pos[axis] = maxK + r + 0.0005;
        else {
          const p = a.pos[axis];
          a.pos[axis] = Math.abs(p + r - minK) < Math.abs(maxK - (p - r)) ? minK - r - 0.0005 : maxK + r + 0.0005;
        }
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
      if (a.vel.y <= 0) { a.pos.y = b.maxY; if (a.vel.y < 0) a.landSpeed = -a.vel.y; a.vel.y = 0; a.grounded = true; }
      else { a.pos.y = b.minY - h - 0.001; a.vel.y = 0; }
    }
    // stick to ground when walking down small steps
    if (!a.grounded && wasGrounded && a.vel.y <= 0 && a.vel.y > -6) {
      for (const b of list) {
        if (a.pos.x + r > b.minX && a.pos.x - r < b.maxX && a.pos.z + r > b.minZ && a.pos.z - r < b.maxZ && b.maxY <= a.pos.y && a.pos.y - b.maxY < 0.6) {
          a.snapDY += b.maxY - a.pos.y; a.pos.y = b.maxY; a.vel.y = 0; a.grounded = true; break;
        }
      }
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
    r.info.autoReset = false;
    r.info.reset();
    r.clear();
    r.render(this.scene, this.camera);
    if (showVM) {
      r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
    }
  }
};
