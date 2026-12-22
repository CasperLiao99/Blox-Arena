/* =====================================================================
   postfx.js — Roblox Studio's screen effects under Lighting (their ask,
   2026-12-22: "add all the lighting instances that roblox studio have"):
     BloomEffect              what's brighter than Threshold glows (Size in
                              pixels, Intensity)
     BlurEffect               everything blurred (the biggest Size counts)
     ColorCorrectionEffect    Brightness, Contrast, Saturation, TintColor,
                              one after another
     ColorGradingEffect       TonemapperPreset Retro: softer, less contrast
     DepthOfFieldEffect       sharp round FocusDistance, blurred nearer and
                              further
     SunRaysEffect            light streaming round what's in front of the
                              sun
   Only when a map has one that's on: then the world is drawn to a picture
   first (smoothed as the screen is), and that picture to the screen
   through these. The game's own screen (health, menus) isn't in it. On Low
   quality only the colours and the blur, as Roblox drops the rest on low
   graphics levels.
   ===================================================================== */
'use strict';

const POST_VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POST_CC = 6;              // ColorCorrectionEffects used at once

const PostFX = {
  on: false, depth: false, fx: null,
  /** what a map has under its Lighting (Lighting.kids) */
  set(kids) {
    const low = Settings.data.quality === 'low', of = c => (kids || []).filter(k => k.c === c && k.on !== false);
    const F = this.fx = {
      bloom: low ? [] : of('BloomEffect').filter(b => b.in > 0), blur: of('BlurEffect').reduce((m, b) => Math.max(m, b.sz), 0),
      cc: of('ColorCorrectionEffect').filter(c => c.bri || c.con || c.sat || c.tc !== '#ffffff').slice(0, POST_CC),
      retro: (of('ColorGradingEffect').pop() || {}).tp === 'ret', dof: low ? null : of('DepthOfFieldEffect').filter(d => d.fi > 0 || d.ni > 0).pop() || null,
      rays: low ? null : of('SunRaysEffect').filter(s => s.in > 0).pop() || null
    };
    this.on = !!(F.bloom.length || F.blur > 0 || F.cc.length || F.retro || F.dof || F.rays) && World.renderer.capabilities.isWebGL2;
    this.depth = this.on && !!F.dof;
    if (!this.on) this.drop();
  },
  drop() {
    for (const k of Object.keys(this.rt || {})) this.rt[k].dispose();
    this.rt = {};
  },
  rt: {},
  /** a picture to draw to, w x h, made once (and again when the window's size changes) */
  target(name, w, h, ms) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    let t = this.rt[name];
    if (t && t.width === w && t.height === h) return t;
    if (t) t.dispose();
    const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false, depthBuffer: !!ms };
    t = this.rt[name] = ms === 2 ? new THREE.WebGLMultisampleRenderTarget(w, h, o) : new THREE.WebGLRenderTarget(w, h, o);
    // (the materials write it as they write the screen: the same shaders, nothing made again)
    if (ms) t.texture.encoding = THREE.sRGBEncoding;
    return t;
  },
  mats: {},
  mat(name, frag, uniforms) {
    let m = this.mats[name];
    if (!m) m = this.mats[name] = new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VS, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending: THREE.NoBlending });
    return m;
  },
  pass(m, to) {
    const r = World.renderer;
    if (!this.sc) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      this.sc = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new THREE.Mesh(g, m); this.quad.frustumCulled = false; this.sc.add(this.quad);
    }
    this.quad.material = m;
    r.setRenderTarget(to || null);
    r.render(this.sc, this.cam);
  },
  copy(tex, to) {
    const m = this.mat('copy', 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }', { t: { value: null } });
    m.uniforms.t.value = tex;
    this.pass(m, to);
  },
  /** a soft blur of tex, about px screen pixels wide, in a smaller picture: { its picture } */
  blurOf(tex, name, px, W, H) {
    // (twice over, in a picture small enough that its nine looks touch: further apart, lines came out as rows of ghosts)
    const s0 = 0.22 * px, k = Math.min(16, 2 ** Math.max(0, Math.ceil(Math.log2(Math.max(s0, 0.01))))), w = W / k, h = H / k, A = this.target(name + 'a', w, h), B = this.target(name + 'b', w, h);
    const m = this.mat('blur', `uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
      void main() { vec4 s = texture2D(t, vUv) * 0.1964; s += (texture2D(t, vUv + d * 1.41) + texture2D(t, vUv - d * 1.41)) * 0.2969; s += (texture2D(t, vUv + d * 3.29) + texture2D(t, vUv - d * 3.29)) * 0.0945; s += (texture2D(t, vUv + d * 5.18) + texture2D(t, vUv - d * 5.18)) * 0.0104; gl_FragColor = s; }`,
    { t: { value: null }, d: { value: new THREE.Vector2() } });
    // (down in halves first, so nothing small flickers as you move)
    let from = tex;
    for (let q = 2; q < k; q *= 2) { const s = this.target(name + 's' + q, W / q, H / q); this.copy(from, s); from = s.texture; }
    const s = Math.max(0.3, s0 / k);
    for (let i = 0; i < 2; i++) {
      m.uniforms.t.value = from; m.uniforms.d.value.set(s / w, 0); this.pass(m, A);
      m.uniforms.t.value = A.texture; m.uniforms.d.value.set(0, s / h); this.pass(m, B);
      from = B.texture;
    }
    return B.texture;
  },

  render(showVM) {
    const W = World, r = W.renderer, F = this.fx, size = this._size || (this._size = new THREE.Vector2()), msaa = (QUALITY[Settings.data.quality] || QUALITY.medium).aa ? 2 : 1;
    r.getDrawingBufferSize(size);
    const w = size.x, h = size.y, px = h / 1080;                    // (Roblox's sizes are in pixels: the same share of any screen)
    const S = this.target('scene', w, h, msaa);
    r.setRenderTarget(S); r.clear();
    r.render(W.scene, W.camera);
    if (F.dof && W.soft.rt) {
      // (what you hold is drawn after it: always sharp)
      const D = F.dof, near = this.blurOf(S.texture, 'dof', 13 * px, w, h);
      const m = this.mat('dof', `uniform sampler2D t; uniform sampler2D b; uniform sampler2D z; uniform vec2 c; uniform vec4 f; varying vec2 vUv;
        void main() { float d = texture2D(z, vUv).x; d = 2.0 * c.x * c.y / max(1e-6, c.y + c.x - (d * 2.0 - 1.0) * (c.y - c.x)) * 2.0;
          float far = f.z * smoothstep(0.0, 1.0, (d - f.x - f.y) / (f.y + 24.0)), nr = f.w * smoothstep(0.0, 1.0, (f.x - f.y - d) / (f.x * 0.5 + 0.5));
          float k = clamp(max(far, nr) * 1.5, 0.0, 1.0); vec4 s = texture2D(t, vUv); gl_FragColor = vec4(mix(s.rgb, texture2D(b, vUv).rgb, k), s.a); }`,
      { t: { value: null }, b: { value: null }, z: { value: null }, c: { value: new THREE.Vector2() }, f: { value: new THREE.Vector4() } });
      m.uniforms.t.value = S.texture; m.uniforms.b.value = near; m.uniforms.z.value = W.soft.rt.depthTexture;
      m.uniforms.c.value.set(W.camera.near, W.camera.far); m.uniforms.f.value.set(D.fd, D.ir, D.fi, D.ni);
      const T = this.target('dofout', w, h);
      this.pass(m, T);
      this.copy(T.texture, S);
    }
    if (showVM) { r.setRenderTarget(S); r.clearDepth(); r.render(W.vmScene, W.vmCamera); }

    const U = { t: { value: null }, bl: { value: null }, bk: { value: 0 }, ry: { value: null }, rk: { value: 0 }, n: { value: 0 }, cv: { value: Array.from({ length: POST_CC }, () => new THREE.Vector3()) },
      ct: { value: Array.from({ length: POST_CC }, () => new THREE.Color(1, 1, 1)) }, retro: { value: 0 } };
    const out = this.mat('out', `uniform sampler2D t; uniform sampler2D bl; uniform float bk; uniform sampler2D ry; uniform float rk; uniform int n; uniform vec3 cv[${POST_CC}]; uniform vec3 ct[${POST_CC}]; uniform float retro; varying vec2 vUv;
      void main() { vec3 c = texture2D(t, vUv).rgb;
        if (bk > 0.0) { vec3 b = texture2D(bl, vUv).rgb * bk; c = 1.0 - (1.0 - min(c, 1.0)) * exp(-b * 1.6); }
        if (rk > 0.0) c += texture2D(ry, vUv).rgb * rk * (1.0 - 0.6 * c);
        if (retro > 0.5) { float g = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(g), c, 0.86); c = (c - 0.5) * 0.84 + 0.49; }
        for (int i = 0; i < ${POST_CC}; i++) { if (i >= n) break;
          c *= ct[i]; c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + cv[i].z); c = clamp((c - 0.5) * (1.0 + cv[i].y) + 0.5 + cv[i].x, 0.0, 1.0); }
        gl_FragColor = vec4(c, 1.0); }`, U).uniforms;
    let main = S.texture;
    // the glow: what's brighter than the Threshold. The picture stops at white, so white and what's nearly white count as far brighter;
    // the bright sky itself hardly (it would wash everything out): its alpha is 0 (lighting.js)
    out.bk.value = 0;
    if (F.bloom.length) {
      const b = F.bloom, I = b.reduce((s, x) => s + x.in, 0), th = b.reduce((s, x) => s + x.th * x.in, 0) / I, sz = b.reduce((s, x) => Math.max(s, x.sz), 0);
      const m = this.mat('bright', `uniform sampler2D t; uniform float th; varying vec2 vUv;
        void main() { vec4 s = texture2D(t, vUv); float m = max(s.r, max(s.g, s.b)), h = pow(m, 2.2) + 3.5 * smoothstep(0.86, 1.0, m);
          gl_FragColor = vec4(s.rgb * s.rgb * max(0.0, h - th) / max(h, 0.001) * mix(0.2, 1.0, s.a), 1.0); }`, { t: { value: null }, th: { value: 0.95 } });
      const B = this.target('bright', w / 2, h / 2);
      m.uniforms.t.value = main; m.uniforms.th.value = th;
      this.pass(m, B);
      out.bl.value = this.blurOf(B.texture, 'bloom', Math.max(2, sz * 1.6 * px), w, h); out.bk.value = I * 1.15;
    }
    // the sun's rays: from every place toward the sun, how much bright sky there is on the way
    out.rk.value = 0;
    if (F.rays) {
      const v = (this._v || (this._v = new THREE.Vector3())).copy(Lighting.sunV).multiplyScalar(50).add(W.camera.position).project(W.camera), dir = W.camera.getWorldDirection(this._d || (this._d = new THREE.Vector3())).dot(Lighting.sunV);
      const k = clamp((dir - 0.25) / 0.35, 0, 1) * clamp(Lighting.sunV.y * 8 + 0.6, 0, 1);
      if (k > 0) {
        const m = this.mat('rays', `uniform sampler2D t; uniform vec2 p; uniform float sp; uniform float asp; uniform vec3 col; varying vec2 vUv;
          void main() { vec2 d = p - vUv; float s = 0.0, l = length(d * vec2(asp, 1.0)); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            for (int i = 0; i < 28; i++) { float k = (float(i) + j) / 28.0; vec2 q = vUv + d * k; if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) { s += 0.5; continue; }
              vec4 c = texture2D(t, q); float near = exp(-length((p - q) * vec2(asp, 1.0)) * 5.0); s += (1.0 - c.a) * (0.25 + near) + step(0.97, min(c.r, c.g)) * near * 1.6; }
            gl_FragColor = vec4(col * s / 28.0 * exp(-l * mix(7.0, 1.1, sp)), 1.0); }`, { t: { value: null }, p: { value: new THREE.Vector2() }, sp: { value: 1 }, asp: { value: 1 }, col: { value: new THREE.Color() } });
        const R = this.target('rays', w / 4, h / 4);
        m.uniforms.t.value = main; m.uniforms.p.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); m.uniforms.sp.value = F.rays.sp; m.uniforms.asp.value = w / h; m.uniforms.col.value.copy(Lighting.skyU.uSunC.value);
        this.pass(m, R);
        out.ry.value = this.blurOf(R.texture, 'raysb', 9 * px, w, h); out.rk.value = F.rays.in * 0.4 * k;
      }
    }
    if (F.blur > 0) main = this.blurOf(main, 'blur', Math.max(1, F.blur * px), w, h);
    out.t.value = main; out.retro.value = F.retro ? 1 : 0; out.n.value = F.cc.length;
    F.cc.forEach((c, i) => { out.cv.value[i].set(c.bri, c.con, c.sat); out.ct.value[i].set(c.tc); });
    this.pass(this.mats.out, null);
  }
};
