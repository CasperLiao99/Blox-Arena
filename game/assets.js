/* =====================================================================
   assets.js — unpacks the Blender build (assets_data.js), and builds
   R15 characters, first-person arms and weapons from it.
   ===================================================================== */
'use strict';

const Assets = {
  data: null,
  templates: {},     // node name -> Object3D template from parts.glb
  rigDefs: {},       // 'r15' | 'vm' -> { joints, parts, index, worldPivot }
  matCache: {},
  ready: false,

  /** bodyOnly: the characters and their animations, no weapons (the website's Avatar Editor: siteavatar.js) */
  async init(bodyOnly) {
    const pack = window.BLOX_ASSETS;
    if (!pack) throw new Error('assets_data.js missing (run blender/build_assets.py)');
    this.data = pack.data;
    const bin = Uint8Array.from(atob(pack.glb), c => c.charCodeAt(0)).buffer;
    const gltf = await new Promise((res, rej) => new THREE.GLTFLoader().parse(bin, '', res, rej));
    for (const node of gltf.scene.children) {
      this.templates[node.name] = node;
      node.traverse(o => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = false;
          if (o.material && o.material.isMeshStandardMaterial) {
            o.material.metalness = Math.min(o.material.metalness, 0.6);
            o.material.roughness = Math.max(o.material.roughness, 0.35);
          }
        }
      });
    }
    for (const type in this.data.rigs) {
      const d = this.data.rigs[type];
      const index = {};
      d.joints.forEach((j, i) => { index[j.name] = i; });
      const worldPivot = {};
      for (const j of d.joints) worldPivot[j.name] = new THREE.Vector3().fromArray(j.world);
      this.rigDefs[type] = { joints: d.joints, parts: d.parts, index, worldPivot };
    }
    if (!bodyOnly) this.mergeWeapons();
    this.buildR15Skin();
    AnimLib.load(this.data);
    // a weapon clip the build doesn't have yet (blender/build_assets.py not re-run): the plain one
    if (!bodyOnly && !AnimLib.get(WEAPON_CLIPS.g17.reload)) WEAPON_CLIPS.g17.reload = PISTOL_CLIPS.reload;
    this.faceTex = this.makeFaceTexture();
    this.ready = true;
  },

  /** one draw call per weapon part: bake each sub-material colour into vertex colours. A part
      painted from an atlas (material "Tex_<atlas>": the knife, the flashbang) keeps its UVs
      and gets that atlas's material instead (item_textures.js). */
  mergeWeapons() {
    this.weaponMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.22 });
    for (const id in this.data.weapons) {
      const parts = this.data.weapons[id].parts, laid = {};
      for (const k in parts) {
        const node = this.templates[parts[k]];
        if (!node) continue;
        node.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
        const pos = [], nor = [], col = [], uvs = [];
        let atlas = null;
        node.traverse(o => {
          if (!o.isMesh) return;
          const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
          const name = (o.material && o.material.name) || '';
          if (name.startsWith('Tex_') && g.attributes.uv) atlas = name.slice(4);
          const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
          const nm = new THREE.Matrix3().getNormalMatrix(m);
          const c = (o.material && o.material.color) || new THREE.Color(0.5, 0.5, 0.5);
          const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, v = new THREE.Vector3();
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
            if (n) { v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } else nor.push(0, 1, 0);
            col.push(c.r, c.g, c.b);
            if (t) uvs.push(t.getX(i), t.getY(i)); else uvs.push(0, 0);
          }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        const painted = atlas && ItemTex.material(atlas);
        if (painted) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, painted || this.weaponMat);
        mesh.name = node.name;
        mesh.position.copy(node.position); mesh.quaternion.copy(node.quaternion); mesh.scale.copy(node.scale);
        this.templates[parts[k]] = laid[k] = mesh;
      }
      // (where a wrap's pattern lies on it: wraps.js. Not what it fires: that flies in its own colours)
      const wrapped = Object.assign({}, laid);
      delete wrapped.proj;
      Wraps.layout(id, wrapped);
    }
  },

  /** the 15 R15 parts merged into one rigidly-skinned mesh = one draw call per character */
  buildR15Skin() {
    const def = this.rigDefs.r15;
    const pos = [], nor = [], si = [], sw = [], role = [];
    const ROLE = { Skin: 0, Shirt: 1, Pants: 2 };
    const v = new THREE.Vector3();
    this.r15Parts = [];
    for (const p of def.parts) {
      const t = this.templates[p.mesh];
      if (!t || !t.isMesh) continue;
      const ji = def.index[p.joint];
      const g = t.geometry.index ? t.geometry.toNonIndexed() : t.geometry;
      t.updateMatrix();
      const nm = new THREE.Matrix3().getNormalMatrix(t.matrix);
      const r = ROLE[t.material && t.material.name] !== undefined ? ROLE[t.material.name] : 1;
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(t.matrix); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        si.push(ji, 0, 0, 0); sw.push(1, 0, 0, 0); role.push(r);
      }
      this.r15Parts.push({ mesh: p.mesh, joint: p.joint, role: t.material ? t.material.name : 'Shirt' });
    }
    this.r15Base = {
      position: new THREE.Float32BufferAttribute(pos, 3),
      normal: new THREE.Float32BufferAttribute(nor, 3),
      skinIndex: new THREE.Uint16BufferAttribute(si, 4),
      skinWeight: new THREE.Float32BufferAttribute(sw, 4),
      role: new Uint8Array(role)
    };
    this.skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: 0.58, metalness: 0 });
  },

  material(role, hex) {
    const key = role + hex;
    let m = this.matCache[key];
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: role === 'Skin' ? 0.5 : 0.62, metalness: 0 });
      this.matCache[key] = m;
    }
    return m;
  },

  makeFaceTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = '#1b1b1f';
    g.beginPath(); g.ellipse(104, 50, 9, 14, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(152, 50, 9, 14, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1b1b1f';
    g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.arc(128, 66, 26, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  },

  /** Build a rig instance. colors: a look ({skin, shirt, pants} hex strings; face, hat, glasses: avatar.js) */
  makeRig(type, colors) {
    const def = this.rigDefs[type];
    const root = new THREE.Group();
    root.name = type + '_root';
    const joints = {};
    const jointList = [];
    const rest = new Float32Array(def.joints.length * 3);
    def.joints.forEach((j, i) => {
      const o = new THREE.Object3D();
      o.name = j.name;
      o.position.fromArray(j.pos);
      rest[i * 3] = j.pos[0]; rest[i * 3 + 1] = j.pos[1]; rest[i * 3 + 2] = j.pos[2];
      (j.parent ? joints[j.parent] : root).add(o);
      joints[j.name] = o;
      jointList.push(o);
    });
    const meshes = [];
    const roles = {};
    let skin = null;
    if (type === 'r15') {
      // one skinned mesh; every vertex follows exactly one joint (rigid, like Roblox parts)
      const b = this.r15Base;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', b.position);
      geo.setAttribute('normal', b.normal);
      geo.setAttribute('skinIndex', b.skinIndex);
      geo.setAttribute('skinWeight', b.skinWeight);
      geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(b.position.count * 3), 3));
      geo.computeBoundingSphere();
      geo.boundingSphere.radius += 1.2;
      skin = new THREE.SkinnedMesh(geo, this.skinMat);
      const inverses = def.joints.map(j => new THREE.Matrix4().makeTranslation(-j.world[0], -j.world[1], -j.world[2]));
      root.add(skin);
      root.updateMatrixWorld(true);
      skin.bind(new THREE.Skeleton(jointList, inverses), new THREE.Matrix4());
      meshes.push(skin);
    } else {
      for (const p of def.parts) {
        const tmpl = this.templates[p.mesh];
        if (!tmpl) continue;
        const m = tmpl.clone();
        m.position.copy(tmpl.position).sub(def.worldPivot[p.joint]);
        m.quaternion.copy(tmpl.quaternion);
        const role = (tmpl.material && tmpl.material.name) || 'Shirt';
        m.userData.role = role;
        joints[p.joint].add(m);
        meshes.push(m);
        (roles[role] = roles[role] || []).push(m);
      }
    }
    const rig = { type, root, joints, jointList, jointIndex: def.index, rest, meshes, roles, face: null, skin };
    if (type === 'r15') {
      // (the face: a strip round the front of the head, its picture's pixels square on it: avatar.js faceGeo)
      const geo = typeof Avatar !== 'undefined' ? Avatar.faceGeo() : new THREE.CylinderGeometry(0.303, 0.303, 0.6, 16, 1, true, Math.PI - 0.75, 1.5);
      const mat = new THREE.MeshStandardMaterial({ map: this.faceTex, transparent: true, roughness: 0.6,
        polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
      const face = new THREE.Mesh(geo, mat);
      face.position.set(0, typeof AV_FACE_Y !== 'undefined' ? AV_FACE_Y : 0.31, 0);
      joints.Head.add(face);
      rig.face = face;
    }
    this.colorRig(rig, colors || {});
    return rig;
  },

  /** first-person arm material: soft, slightly glossy, with a light rim on the edges */
  vmMaterial(role, hex) {
    const key = 'vm' + role + hex;
    let m = this.matCache[key];
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.42, metalness: 0 });
      m.onBeforeCompile = sh => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\n' +
          'float rimF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);\n' +
          'gl_FragColor.rgb += vec3(0.32) * rimF;');
      };
      this.matCache[key] = m;
    }
    return m;
  },

  colorRig(rig, colors) {
    const pick = { Skin: colors.skin || '#f5cd30', Shirt: colors.shirt || '#2f6fdb', Pants: colors.pants || '#2b3445' };
    rig.colors = pick;
    if (rig.type === 'vm') {
      for (const role in rig.roles) {
        const mat = this.vmMaterial(role, pick[role] || pick.Shirt);
        for (const m of rig.roles[role]) m.material = mat;
      }
      return;
    }
    if (rig.skin) {
      const cs = [new THREE.Color(pick.Skin), new THREE.Color(pick.Shirt), new THREE.Color(pick.Pants)];
      const attr = rig.skin.geometry.attributes.color, roles = this.r15Base.role;
      for (let i = 0; i < roles.length; i++) { const c = cs[roles[i]]; attr.array[i * 3] = c.r; attr.array[i * 3 + 1] = c.g; attr.array[i * 3 + 2] = c.b; }
      attr.needsUpdate = true;
    }
    for (const role in rig.roles) {
      const mat = this.material(role, pick[role] || pick.Shirt);
      for (const m of rig.roles[role]) m.material = mat;
    }
    if (typeof Avatar !== 'undefined') Avatar.dress(rig, colors);     // (its face, hat and glasses: avatar.js)
  },

  setShadows(rig, cast) {
    // (they take shadows too: someone walking into a wall's shadow goes dark with it; the face as well)
    rig.root.traverse(o => { if (o.isMesh) { o.receiveShadow = true; if (o !== rig.face && !o.userData.ring) o.castShadow = cast; } });     // (a charm's glass ring casts none: clear glass)
  },

  /** Weapon parts as fresh Object3Ds keyed by part name (body, mag, slide, pump, pin, spoon, string, left).
      Not what it fires ("proj": the RPG's rocket in flight, an arrow, a dagger): projPart */
  weaponParts(id) {
    const w = this.data.weapons[id];
    if (!w) return null;
    const out = {};
    for (const k in w.parts) {
      if (k === 'proj') continue;
      const t = this.templates[w.parts[k]];
      if (t) out[k] = t.clone(true);
    }
    return out;
  },
  /** what a weapon fires, as it flies: its point at the origin, along -z (projectiles.js) */
  projPart(id) {
    const w = this.data.weapons[id], t = w && w.parts.proj && this.templates[w.parts.proj];
    return t ? t.clone(true) : null;
  },
  points(id) {
    const w = this.data.weapons[id];
    const out = {};
    if (!w) return out;
    for (const k in w.points) out[k] = new THREE.Vector3().fromArray(w.points[k]);
    return out;
  }
};
