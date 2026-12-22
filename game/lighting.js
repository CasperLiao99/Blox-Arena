/* =====================================================================
   lighting.js — a map's light, as Roblox Studio's Lighting (their ask,
   2026-12-22: "make the lighting settings the same as roblox studio ...
   and also add all the lighting instances that roblox studio have").
     Lighting       Ambient (what the sky doesn't reach), OutdoorAmbient
                    (what it does), Brightness (the sun's: Roblox's
                    Baseplate has 3), ColorShift_Top / _Bottom,
                    EnvironmentDiffuseScale / SpecularScale (the sky's own
                    light and reflections), GlobalShadows, ShadowSoftness,
                    LightingStyle, ClockTime and GeographicLatitude (where
                    the sun is; the moon at night), ExposureCompensation,
                    FogColor / FogStart / FogEnd
     Sky            its six pictures, stars, the sun and the moon
     Atmosphere     Density, Offset, Haze, Glare, Color, Decay
     Clouds         Cover, Density, Color
     the effects    Bloom, Blur, ColorCorrection... (postfx.js)
     lights         PointLight, SpotLight, SurfaceLight (in parts)
   Ambient lights every side of a part the same. The old light from below
   was a colour of its own ("Ambient Ground"): a dark one made every
   underside nearly black (their report, 2026-12-22: "ultra dark shadow at
   part's bottom"). A map from before this keeps its look through
   ofTheme(), without that colour.
   How: three.js's own light code, with ours in it (patch()): every lit
   material asks how much sky it sees (a coarse 3D picture of the map,
   voxels()), adds the ambient, and the map's lights one by one, so any
   number of lights goes on and off without a shader being made again.
   Only while the world is drawn (begin / end): the menus' scenes and
   the item pictures are lit as they always were.
   ===================================================================== */
'use strict';

const LIT_MAX = 24;             // map lights shining at once (the nearest ones; fewer on Medium and Low)
const LIT_TILE = 256, LIT_ATLAS = 2048;      // the lights' own shadows: one picture, six tiles a light
/*OFTHEME*/
const LIT_SUN = 2 / 3;          // the sun's strength for a Brightness of 1 (so 3, a new map's, is the 2 of ours these maps always had)
const LIT_TILT = 23.5;          // the earth's tilt, as Roblox's sun has it
/** the ClockTime and the GeographicLatitude that put the sun at d */
function litClock(d) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1, x = d[0] / l, y = d[1] / l, z = d[2] / l;
  const a = Math.atan2(x, -y), o = Math.asin(Math.max(-1, Math.min(1, z)));
  return [Math.round(((a / (Math.PI * 2) * 24) + 24) % 24 * 1e4) / 1e4, Math.round((o * 180 / Math.PI + LIT_TILT) * 1e3) / 1e3];
}
/** a map without a Lighting of its own (one from before 2026-12-22, a built-in one): what its theme said, as Lighting's properties
    (base: the rest of them). No page in here: the server's scripts read their map's light with it too (rbx_worker.js, between the marks) */
function litOfTheme(th, base) {
  th = th || {};
  const C = h => { const n = parseInt(String(h).slice(1), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const hex = c => '#' + c.map(v => (Math.max(0, Math.min(1, v)) * 255 | 0).toString(16).padStart(2, '0')).join('');
  // the light all round: what its sides had. Not its "Ambient Ground": that's what made the undersides black
  const k = Number.isFinite(th.hemi) ? th.hemi : 0.55, g = C('#c6c4bf'), amb = C(th.hemiSky || '#d6e6ff').map((v, i) => (v + (g[i] - v) * 0.4) * k);
  const sun = Number.isFinite(th.sun) ? th.sun : 2, br = Math.round(sun / LIT_SUN * 1000) / 1000;
  const [ti, la] = litClock(Array.isArray(th.sunDir) && th.sunDir.length === 3 ? th.sunDir : [0.55, 0.78, 0.32]);
  // (a faint cool light from the side away from the sun, which they always had)
  const cb = sun > 0.05 ? hex(C('#bfd2ff').map(v => v * Math.min(1, 0.12 / sun))) : '#000000';
  return Object.assign({}, base, { am: hex(amb), oa: hex(amb), br: Math.min(10, br), cb, ed: 0, es: 1, ao: 0, ti, la,
    fc: th.fog || th.skyHorizon || '#d6ecff', fs: (Number.isFinite(th.fogNear) ? th.fogNear : 80) * 2, fe: (Number.isFinite(th.fogFar) ? th.fogFar : 210) * 2 });
}
/*OFTHEMEEND*/

/** Lighting's properties where a map doesn't say (a new map's): instances.js's schema's, put in here by it */
const LIT_NEW = {};

const LitGL = {
  // in every shader (common): what the fog, the exposure and the sky need
  common: `
#ifndef LT_C
#define LT_C
uniform float ltOn; uniform float ltExp; uniform vec3 ltEye; uniform mat3 ltCam; uniform vec3 ltSun;
uniform vec4 ltAtm; uniform vec4 ltAt2; uniform vec3 ltAtC; uniform vec3 ltAtD; uniform vec3 ltHor; uniform vec3 ltTop;
#endif
`,
  // the air (Atmosphere), in the colours as they're shown. ltAtm: how thick a stud of it is, Offset, StartDistance;
  // ltAt2: Haze, Glare, how light the sky is (day 1, night near 0)
  air: `
vec3 ltAir( vec3 v ) {
	float s = 0.5 + 0.5 * dot( v, ltSun );
	vec3 c = mix( ltAtC, ltAtD, min( 1.0, ltAt2.x * ltAt2.y ) * ( 1.0 - s ) );
	c += vec3( 1.0, 0.95, 0.84 ) * min( ltAt2.x, 1.5 ) * ltAt2.y * ( 0.045 * pow( s, 6.0 ) + 0.06 * pow( s, 60.0 ) );
	return c * ltAt2.z;
}
float ltHazeAt( float h ) { return 1.0 - exp( - ltAt2.x * 0.9 * exp( - max( h, 0.0 ) * 7.0 / ( 0.6 + ltAt2.x * 0.5 ) ) ); }
vec4 ltFog( vec3 v, float d ) {
	float s = max( d * 2.0 - ltAtm.z, 0.0 );
	vec3 sky = mix( mix( ltHor, ltTop, sqrt( clamp( v.y, 0.0, 1.0 ) ) ), ltAir( v ), ltHazeAt( v.y ) );
	return vec4( mix( sky, ltAir( v ), 0.35 + 0.65 * clamp( max( ltAtm.y, ltAt2.x * 0.5 ), 0.0, 1.0 ) ), 1.0 - exp( - s * ltAtm.x ) );
}
`,
  // the lit materials' (after their light functions). ltVox: how much sky each place sees; ltL: the map's lights, 5 rows each
  lit: `
#ifndef LT_F
#define LT_F
#if __VERSION__ >= 300
uniform highp sampler3D ltVox;
uniform highp sampler3D ltWall;
#define LT_AT( m, i ) texelFetch( m, i, 0 )
#endif
uniform vec3 ltVoxA; uniform vec3 ltVoxB; uniform float ltVoxN;
uniform vec3 ltAmb; uniform vec3 ltOut; uniform vec3 ltBot; uniform vec3 ltEnv[ 6 ]; uniform vec4 ltMisc;
uniform vec3 ltShade; uniform int ltN; uniform vec4 ltL[ ${LIT_MAX * 5} ]; uniform sampler2D ltTiles;
float ltSky( vec3 p, vec3 n ) {
#if __VERSION__ >= 300
	// (r: how much it sees times g: how open the cell is; what's inside a wall counts for nothing, or the light outside came through)
	if ( ltVoxN > 0.0 ) {
		vec3 q = ( p - ltVoxA ) / ltVoxN + n * 0.85 - 0.5, o = floor( q + 0.5 );
		// (a wall across the cell it's in: only what's on this side of the wall, or a dark room with thin walls had light lines in its corners)
		vec3 k = LT_AT( ltWall, clamp( ivec3( o ), ivec3( 0 ), textureSize( ltWall, 0 ).xzy - 1 ).xzy ).rgb * 255.0;
		// (0.35: past the cell's middle, so none of the cells beyond the wall; and no less than a wall's own face is at, which stays where it was)
		q = mix( q, mix( min( q, o - 0.35 ), max( q, o + 0.35 ), step( ( k - 1.0 ) / 254.0, q - o + 0.5 ) ), step( 0.5, k ) );
		vec3 f = floor( q );
		q -= f; q = f + q * q * ( 3.0 - 2.0 * q ) + 0.5;          // (less of the cells further off: from past a thin wall's corner, light came in)
		vec2 t = texture( ltVox, ( q * ltVoxN * ltVoxB ).xzy ).rg;
		return clamp( t.r / max( t.g, 0.002 ), 0.0, 1.0 );
	}
#endif
	return 1.0;
}
vec3 ltAmbient( vec3 n, float v ) {
	vec3 q = n * n;
	vec3 e = q.x * ( n.x > 0.0 ? ltEnv[ 0 ] : ltEnv[ 1 ] ) + q.y * ( n.y > 0.0 ? ltEnv[ 2 ] : ltEnv[ 3 ] ) + q.z * ( n.z > 0.0 ? ltEnv[ 4 ] : ltEnv[ 5 ] );
	return ( mix( ltAmb, ltOut, v ) + e * v ) * ( 1.0 - ltMisc.x * 0.22 * ( 1.0 - v ) ) + ltBot * max( 0.0, - dot( n, ltSun ) );
}
#if __VERSION__ >= 300
// a light's own shadow: six pictures round it (Lighting.tiles), how far the first thing is that way
float ltTile( float t, vec3 v, float r ) {
	vec3 a = abs( v ); float f, m; vec2 q;
	if ( a.x >= a.y && a.x >= a.z ) { m = a.x; f = v.x > 0.0 ? 0.0 : 1.0; q = vec2( v.x > 0.0 ? v.z : - v.z, v.y ); }
	else if ( a.y >= a.z ) { m = a.y; f = v.y > 0.0 ? 2.0 : 3.0; q = vec2( v.y > 0.0 ? v.x : - v.x, v.z ); }
	else { m = a.z; f = v.z > 0.0 ? 4.0 : 5.0; q = vec2( v.z > 0.0 ? - v.x : v.x, v.y ); }
	vec2 p = clamp( ( q / m * 0.5 + 0.5 ) * ${LIT_TILE}.0, 1.0, ${LIT_TILE - 1}.0 ) - 0.5, b = floor( p ), w = p - b;
	float i = t + f, z = length( v ) / r - 0.004, s = 0.0;
	ivec2 o = ivec2( mod( i, ${LIT_ATLAS / LIT_TILE}.0 ), floor( i / ${LIT_ATLAS / LIT_TILE}.0 ) ) * ${LIT_TILE};
	for ( int y = 0; y < 2; y ++ ) for ( int x = 0; x < 2; x ++ ) {
		ivec2 c = clamp( ivec2( b ) + ivec2( x, y ), ivec2( 0 ), ivec2( ${LIT_TILE - 1} ) );
		s += ( x == 0 ? 1.0 - w.x : w.x ) * ( y == 0 ? 1.0 - w.y : w.y ) * step( z, unpackRGBAToDepth( LT_AT( ltTiles, o + c ) ) );
	}
	return s;
}
// the map's light i at p (n: its side): where it comes from and how strong, false when it doesn't reach
bool ltLight( int i, vec3 p, vec3 n, out vec3 L, out vec3 col ) {
	vec4 a = ltL[ i * 5 ], b = ltL[ i * 5 + 1 ], c = ltL[ i * 5 + 2 ];
	float ty = mod( a.w, 4.0 ), ti = floor( a.w / 4.0 ) - 1.0;
	vec3 q = a.xyz;
	if ( ty > 1.5 ) {
		vec4 r = ltL[ i * 5 + 3 ], u = ltL[ i * 5 + 4 ];
		q += r.xyz * clamp( dot( p - a.xyz, r.xyz ), - r.w, r.w ) + u.xyz * clamp( dot( p - a.xyz, u.xyz ), - u.w, u.w );
	}
	vec3 d = q - p; float l = length( d );
	if ( l >= b.w ) return false;
	L = d / max( l, 1e-4 );
	float k = 1.0 - l / b.w;
	k = ltMisc.w > 0.5 ? k * k * 2.2 / ( 1.0 + l * l * 0.12 ) : pow( k, 1.4 );
	if ( ty > 0.5 ) k *= smoothstep( c.w, mix( c.w, 1.0, 0.35 ), dot( - L, c.xyz ) );
	if ( k <= 0.0 || dot( n, L ) <= 0.0 ) return false;
	if ( ti >= 0.0 ) k *= ltTile( ti, p + n * ( 0.03 + l * 0.012 ) - a.xyz, b.w );
	col = b.rgb * k;
	return k > 0.0;
}
#else
bool ltLight( int i, vec3 p, vec3 n, out vec3 L, out vec3 col ) { L = n; col = vec3( 0.0 ); return false; }
#endif
#endif
`,
  // the sun's shadow: a box of w texels over the shadow picture, each counted for as much of it as is in the box, so its edge is
  // even whatever the width (ShadowSoftness). A wide one's fully lit and fully dark places are told from nine looks
  shadow: `
#if __VERSION__ >= 300
	float ltBox( sampler2D m, vec2 size, vec2 uv, float z, float w ) {
		vec2 p = uv * size, lo = p - 0.5 * w, hi = p + 0.5 * w, fl = floor( lo ), top = size - 1.0;
		if ( w > 3.4 ) {
			float e = 0.0;
			for ( int y = 0; y < 3; y ++ ) for ( int x = 0; x < 3; x ++ ) e += step( z, unpackRGBAToDepth( LT_AT( m, ivec2( clamp( floor( lo + vec2( x, y ) * 0.5 * w ), vec2( 0.0 ), top ) ) ) ) );
			if ( e < 0.5 ) return 0.0;
			if ( e > 8.5 ) return 1.0;
		}
		float s = 0.0;
		for ( int y = 0; y < 9; y ++ ) {
			float ty = fl.y + float( y );
			if ( ty >= hi.y ) break;
			float wy = min( ty + 1.0, hi.y ) - max( ty, lo.y );
			for ( int x = 0; x < 9; x ++ ) {
				float tx = fl.x + float( x );
				if ( tx >= hi.x ) break;
				s += wy * ( min( tx + 1.0, hi.x ) - max( tx, lo.x ) ) * step( z, unpackRGBAToDepth( LT_AT( m, ivec2( clamp( vec2( tx, ty ), vec2( 0.0 ), top ) ) ) ) );
			}
		}
		return s / ( w * w );
	}
#endif
`
};

const Lighting = {
  p: {}, kids: [], def: null,
  sunV: new THREE.Vector3(0, 1, 0), moonV: new THREE.Vector3(0, -1, 0),
  lights: [], day: 1,
  // the shaders' own values, the same objects in every material (onBuild)
  u: {
    ltOn: { value: 0 }, ltExp: { value: 1 }, ltEye: { value: new THREE.Vector3() }, ltCam: { value: new THREE.Matrix3() }, ltSun: { value: new THREE.Vector3(0, 1, 0) },
    ltAtm: { value: new THREE.Vector4(0, 0, 0, 0) }, ltAt2: { value: new THREE.Vector4(0, 0, 1, 0) }, ltAtC: { value: new THREE.Color(1, 1, 1) }, ltAtD: { value: new THREE.Color(1, 1, 1) },
    ltHor: { value: new THREE.Color(1, 1, 1) }, ltTop: { value: new THREE.Color(1, 1, 1) },
    ltVox: { value: null }, ltWall: { value: null }, ltVoxA: { value: new THREE.Vector3() }, ltVoxB: { value: new THREE.Vector3(1, 1, 1) }, ltVoxN: { value: 0 },
    ltAmb: { value: new THREE.Color(0, 0, 0) }, ltOut: { value: new THREE.Color(0, 0, 0) }, ltBot: { value: new THREE.Color(0, 0, 0) },
    ltEnv: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()) },
    ltMisc: { value: new THREE.Vector4(1, 1, 1, 0) },          // AmbientOcclusionIntensity, the sky picture's share on shiny things (light, reflections), LightAttenuationMode Realistic
    ltShade: { value: new THREE.Vector3(1, 3, 1) },            // GlobalShadows, how many texels wide a shadow's edge is, the sun's gloss (LightingStyle Soft: none)
    ltN: { value: 0 }, ltL: { value: Array.from({ length: LIT_MAX * 5 }, () => new THREE.Vector4()) }, ltTiles: { value: null }
  },

  /** three.js's shader parts with ours in them: once, before anything is drawn */
  patch() {
    const C = THREE.ShaderChunk, L = THREE.ShaderLib;
    const put = (k, a, b) => { if (!C[k].includes(a)) { console.warn('lighting: ' + k + ' is not as expected'); return; } C[k] = C[k].replace(a, b); };
    C.common += LitGL.common;
    // the fog: how far it is and which way, so the Atmosphere's air can be as thick and as light as it is there
    put('fog_pars_vertex', 'varying float fogDepth;', 'varying float fogDepth;\n\tvarying vec3 vFogP;');
    put('fog_vertex', 'fogDepth = - mvPosition.z;', 'fogDepth = - mvPosition.z;\n\tvFogP = mvPosition.xyz;');
    put('fog_pars_fragment', 'varying float fogDepth;', 'varying float fogDepth;\n\tvarying vec3 vFogP;\n#ifdef LT_C' + LitGL.air + '#endif\n');
    put('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
	#ifdef LT_C
		if ( ltOn > 0.5 && ltAtm.x > 0.0 ) {
			vec3 ltV = ltCam * vFogP; float ltD = length( ltV );
			vec4 ltF = ltFog( ltV / max( ltD, 1e-4 ), ltD );
			gl_FragColor.rgb = mix( gl_FragColor.rgb, ltF.rgb, ltF.a );
		} else
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
    // ExposureCompensation on what isn't tone mapped (Neon, the GUIs)
    C.tonemapping_fragment += '\n#if defined( LT_C ) && ! defined( TONE_MAPPING )\n\tif ( ltOn > 0.5 ) gl_FragColor.rgb *= ltExp;\n#endif\n';
    // the shadow's edge, as soft as ShadowSoftness says
    C.shadowmap_pars_fragment = LitGL.lit + C.shadowmap_pars_fragment;
    put('shadowmap_pars_fragment', 'float getShadow( sampler2D shadowMap,', LitGL.shadow + '\tfloat getShadow( sampler2D shadowMap,');
    put('shadowmap_pars_fragment', '\t\tif ( frustumTest ) {\n', `
		#if __VERSION__ >= 300
		if ( ltOn > 0.5 ) {
			if ( ltShade.x < 0.5 || ! frustumTest ) return 1.0;
			vec2 ltE = abs( shadowCoord.xy - 0.5 ) * 2.0;
			return mix( ltBox( shadowMap, shadowMapSize, shadowCoord.xy, shadowCoord.z, ltShade.y ), 1.0, smoothstep( 0.9, 1.0, max( ltE.x, ltE.y ) ) );
		}
		#endif
		if ( frustumTest ) {
`);
    // (a side turned from the sun has none of its light: its shadow needn't be looked up)
    put('lights_fragment_begin', 'all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ]', 'all( bvec2( directLight.visible && dot( geometry.normal, directLight.direction ) > 0.0, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ]');
    // the ambient and the map's lights
    put('lights_fragment_begin', '#if defined( RE_IndirectSpecular )', `#if defined( RE_IndirectDiffuse ) && defined( LT_F )
	if ( ltOn > 0.5 ) {
		vec3 ltP = ltEye + ltCam * geometry.position, ltNo = ltCam * geometry.normal, ltD, ltK;
		irradiance += PI * ltAmbient( ltNo, ltSky( ltP, ltNo ) );
		for ( int i = 0; i < ${LIT_MAX}; i ++ ) {
			if ( i >= ltN ) break;
			if ( ltLight( i, ltP, ltNo, ltD, ltK ) ) {
				directLight.color = ltK; directLight.direction = ltD * ltCam; directLight.visible = true;
				RE_Direct( directLight, geometry, material, reflectedLight );
			}
		}
	}
#endif
#if defined( RE_IndirectSpecular )`);
    // the sky's picture on shiny things (characters, weapons): as strong as the sky is, and EnvironmentSpecularScale
    put('lights_fragment_end', '#if defined( RE_IndirectDiffuse )', `#ifdef LT_F
	if ( ltOn > 0.5 ) {
		#if defined( RE_IndirectDiffuse )
			iblIrradiance *= ltMisc.y;
		#endif
		#if defined( RE_IndirectSpecular )
			radiance *= ltMisc.z; clearcoatRadiance *= ltMisc.z;
		#endif
		reflectedLight.directSpecular *= ltShade.z;
	}
#endif
#if defined( RE_IndirectDiffuse )`);
    // the flat-lit ones (the ground, pictures on parts, all of a map on Low): the sun by the corner as before, ours by the pixel, or a
    // lamp in the middle of a big floor would light nothing
    const lv = L.lambert.vertexShader, lf = L.lambert.fragmentShader;
    L.lambert.vertexShader = lv.replace('varying vec3 vIndirectFront;', 'varying vec3 vIndirectFront;\nvarying vec3 vLtP;\nvarying vec3 vLtN;')
      .replace('#include <lights_lambert_vertex>', '#include <lights_lambert_vertex>\n\tvLtP = mvPosition.xyz; vLtN = normalize( transformedNormal );');
    L.lambert.fragmentShader = lf.replace('varying vec3 vIndirectFront;', 'varying vec3 vIndirectFront;\nvarying vec3 vLtP;\nvarying vec3 vLtN;')
      .replace('#include <aomap_fragment>', `if ( ltOn > 0.5 ) {
		vec3 ltP = ltEye + ltCam * vLtP, ltNo = ltCam * normalize( vLtN ), ltD, ltK;
		#ifdef DOUBLE_SIDED
			if ( ! gl_FrontFacing ) ltNo = - ltNo;
		#endif
		vec3 ltS = ltAmbient( ltNo, ltSky( ltP, ltNo ) );
		for ( int i = 0; i < ${LIT_MAX}; i ++ ) {
			if ( i >= ltN ) break;
			if ( ltLight( i, ltP, ltNo, ltD, ltK ) ) ltS += ltK * dot( ltNo, ltD );
		}
		reflectedLight.indirectDiffuse += ltS * diffuseColor.rgb;
	}
	#include <aomap_fragment>`);
    // (Reflectance, metal and glass: the sky in them)
    put('envmap_fragment', '#ifdef ENVMAP_BLENDING_MULTIPLY', '#if defined( LT_C ) && defined( LT_F )\n\t\tfloat ltR = ltOn > 0.5 ? ltMisc.z : 1.0;\n\t#else\n\t\tfloat ltR = 1.0;\n\t#endif\n\t#ifdef ENVMAP_BLENDING_MULTIPLY');
    C.envmap_fragment = C.envmap_fragment.split('specularStrength * reflectivity').join('specularStrength * reflectivity * ltR');
    // every material gets the shared values, whoever made it
    const u = this.u;
    THREE.Material.prototype.onBuild = function (sh) { if (!this.isShaderMaterial && !this.isRawShaderMaterial) Object.assign(sh.uniforms, u); };
  },

  // ---------------------------------------------------------------- a map's
  /** where the sun is at ClockTime t, latitude la: Roblox's (it rises toward +X at 6:00, sets at 18:00) */
  sunAt(t, la, out) {
    const a = t / 24 * Math.PI * 2, o = (la - LIT_TILT) * Math.PI / 180;
    return (out || new THREE.Vector3()).set(Math.sin(a) * Math.cos(o), -Math.cos(a) * Math.cos(o), Math.sin(o));
  },
  /** the ClockTime and latitude that put the sun at d: [t, la] */
  clockOf: d => litClock(d),
  /** a map without a Lighting of its own (one from before 2026-12-22, a built-in one): what its theme said, as Lighting's */
  ofTheme: th => litOfTheme(th, LIT_NEW),
  /** a map's light: its own Lighting (def.light: Lighting's properties and k, what's in it), or its theme's */
  set(def) {
    this.def = def;
    const th = (def && def.theme) || {}, own = def && def.light;
    this.theme = th;
    this.p = own ? Object.assign({}, LIT_NEW, own) : this.ofTheme(th);
    this.kids = own && Array.isArray(own.k) ? (typeof instCleanList === 'function' ? instCleanList(own.k, 'light') : own.k) : [];
    this.apply();
  },
  kid(c) { return this.kids.find(k => k.c === c && k.on !== false) || null; },

  /** the sun, the ambient and the sky's colours, from the properties p (th: the map's own settings; S: its Sky's pictures) */
  calc(p, th, S) {
    const lin = h => new THREE.Color(h).convertSRGBToLinear(), raw = h => new THREE.Color(h);
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const sunV = this.sunAt(p.ti, p.la), e = sunV.y, up = smooth(-0.02, 0.1, e), mo = smooth(-0.02, 0.1, -e) * 0.1, day = smooth(-0.14, 0.14, e), dusk = Math.exp(-((e / 0.15) ** 2));
    // the light with shadows: the sun's by day (orange while it's low), the moon's by night
    const sunny = up >= mo, c = new THREE.Color(), soft = p.ls === 's', sh = p.gs !== false;
    if (sunny) c.setRGB(1, 0.5, 0.2).lerp(raw('#fff0d8'), smooth(-0.02, 0.36, e)); else c.setRGB(0.62, 0.74, 1);
    c.add(raw(p.ct));
    // what the sky reaches and doesn't. Without GlobalShadows there's no indoors: Ambient everywhere, OutdoorAmbient not used
    const am = raw(p.am), oa = raw(p.oa);
    oa.setRGB(Math.max(am.r, oa.r), Math.max(am.g, oa.g), Math.max(am.b, oa.b));
    // the sky's colours at this hour
    const top = new THREE.Color(0.0035, 0.0055, 0.015).lerp(S ? S.avg[2] : lin(th.skyTop || '#5aa7ff'), day), hor = new THREE.Color(0.011, 0.015, 0.03).lerp(S ? S.hor : lin(th.skyHorizon || '#d6ecff'), day);
    return { sunV, day, dusk, sunny, c, I: p.br * LIT_SUN * (sunny ? up : mo), am, oa: sh ? oa : am, top, hor, horD: hor.clone().lerp(new THREE.Color(0.75, 0.34, 0.16), dusk * 0.45), soft, sh };
  },
  /** a map's light for a picture of it (ui.js makeMapThumb): { sun (its way), c, I, amb, sky }, or null: one without a Lighting of its own */
  still(def) {
    if (!def.light) return null;
    const p = Object.assign({}, LIT_NEW, def.light), K = this.calc(p, def.theme || {}, null), k = Math.pow(2, p.ex || 0);
    const amb = K.oa.clone().add(K.horD.clone().lerp(K.top, 0.4).multiplyScalar(p.ed * 0.3)).multiplyScalar(k), sky = K.horD.clone().multiplyScalar(k);
    return { sun: K.sunny ? K.sunV : K.sunV.clone().negate(), c: K.c, I: K.I * k, amb, sky: sky.setRGB(Math.min(1, sky.r), Math.min(1, sky.g), Math.min(1, sky.b)) };
  },

  /** everything worked out from the properties: on a new map, and whenever one changes */
  apply() {
    const p = this.p, th = this.theme || {}, u = this.u, W = World, raw = h => new THREE.Color(h);
    // (the sky's colours: its own drawing's, or the average of its pictures: skyPics)
    const S = this.pics && this.pics.ok ? this.pics : null, K = this.calc(p, th, S), { sunny, top, hor, soft, sh } = K;
    const day = this.day = K.day, dusk = this.dusk = K.dusk;
    this.sunV.copy(K.sunV); this.moonV.copy(K.sunV).negate();
    W.sunDir.copy(sunny ? this.sunV : this.moonV);
    W.sun.color.copy(K.c); W.sun.intensity = K.I;
    W.vmSun.color.copy(K.c);
    u.ltSun.value.copy(this.sunV);
    u.ltAmb.value.copy(K.am); u.ltOut.value.copy(K.oa);
    u.ltBot.value.copy(raw(p.cb)).multiplyScalar(K.I);
    const horD = K.horD, gnd = raw(th.ground || '#7cb368').convertSRGBToLinear();
    const ex = Math.pow(2, p.ex || 0);
    u.ltTop.value.copy(top).multiplyScalar(ex).convertLinearToSRGB(); u.ltHor.value.copy(horD).multiplyScalar(ex).convertLinearToSRGB();
    for (const k of [u.ltTop, u.ltHor]) k.value.setRGB(Math.min(1, k.value.r), Math.min(1, k.value.g), Math.min(1, k.value.b));
    // its light on every side (EnvironmentDiffuseScale): from above, the sides, and off the ground
    const dull = (col, k) => { const l = col.r * 0.2126 + col.g * 0.7152 + col.b * 0.0722; return new THREE.Vector3(col.r + (l - col.r) * 0.4, col.g + (l - col.g) * 0.4, col.b + (l - col.b) * 0.4).multiplyScalar(k); };
    const gl = gnd.clone().multiplyScalar(0.05 + 0.27 * day), side = i => (S ? S.avg[i].clone().multiplyScalar(0.05 + 0.95 * day) : horD.clone().lerp(top, 0.2));
    const E = u.ltEnv.value, k = p.ed * 0.45;
    [0, 1, 4, 5].forEach(i => E[i].copy(dull(side(i), 0.5 * k)).add(dull(gl, 0.5 * k)));
    E[2].copy(dull(horD.clone().lerp(top, 0.5), k)); E[3].copy(dull(gl, k * 1.55));
    // (the picture of the sky on characters and weapons was made for daylight)
    u.ltMisc.value.set(p.ao, (1 - p.ed) * (0.12 + 0.88 * day), p.es * (0.12 + 0.88 * day), p.lam === 'real' ? 1 : 0);
    // the shadows' edge: a fifth of a stud wide at Roblox's own 0.2, two studs at 1 (LightingStyle Soft: always soft, and nothing shines)
    this.shade(sh, soft ? 1 : p.ss);
    u.ltShade.value.z = soft ? 0 : 1;
    u.ltExp.value = ex;
    // the fog, or the Atmosphere's air instead
    const A = this.kid('Atmosphere'), fog = W.scene.fog || (W.scene.fog = new THREE.Fog(0xffffff, 80, 210));
    if (A) {
      u.ltAtm.value.set(0.0115 * Math.pow(A.de, 2.6) * (1 + A.hz * 0.6), A.of, A.sd, 0);
      u.ltAt2.value.set(A.hz, A.gl, 0.05 + 0.95 * day, 0);
      u.ltAtC.value.set(A.col); u.ltAtD.value.set(A.dc);
      fog.near = 1e6; fog.far = 1e6 + 1;
    } else {
      u.ltAtm.value.set(0, 0, 0, 0); u.ltAt2.value.set(0, 0, 1, 0);
      fog.color.set(p.fc);
      if (p.fe < 20000) { fog.near = Math.min(p.fs, p.fe - 1) / 2; fog.far = p.fe / 2; } else { fog.near = 1e6; fog.far = 1e6 + 1; }
    }
    this.reach();
    this.drawSky(top, hor, gnd, ex);
    this.envDue = true;
    if (typeof PostFX !== 'undefined') PostFX.set(this.kids);
    this.pick = 0;
  },
  /** how far the camera draws: to where the fog has covered everything, or as far as the quality goes without one */
  reach() {
    // (PrioritizeLightingQuality off: Roblox keeps the view distance and lets the lighting go first; here, half the lights, and further)
    const W = World, q = Settings.data.quality, f = W.scene.fog, most = (q === 'low' ? 500 : q === 'high' ? 2400 : 1500) * (this.p.pq === false ? 1.5 : 1);
    const old = (QUALITY[q] || QUALITY.medium).far, far = f && f.far < 1e5 ? clamp(f.far * 1.06, Math.min(old, 120), most) : most;
    if (Math.abs(W.camera.far - far) > 0.5) { W.camera.far = far; W.camera.updateProjectionMatrix(); }
  },
  /** the sun's shadow picture and its edge: s 0 hard to 1 soft. A soft one is drawn smaller, so its edge is still only a few of its
      texels wide; what's lit starts a little off its surface, by as much as the edge reaches (or it would shade itself) */
  shade(on, s) {
    const W = World, L = W.sun.shadow, q = QUALITY[Settings.data.quality] || QUALITY.medium, r = W.shadowR || q.shadowR;
    const wide = 0.035 + 0.07 * Math.min(1, s / 0.2) + 0.9 * Math.max(0, s - 0.2) / 0.8;       // (units: the edge from lit to dark)
    let size = q.shadowSize;
    while (size > 1024 && wide / (2 * r / size) > 7) size /= 2;
    const texel = 2 * r / size, w = clamp(wide / texel, 1, 7);
    if (L.mapSize.x !== size) { if (L.map) { L.map.dispose(); L.map = null; } L.mapSize.set(size, size); }
    L.normalBias = texel * (w * 0.5 + 0.75);
    this.u.ltShade.value.x = on ? 1 : 0; this.u.ltShade.value.y = w;
    this.shadows = on;
  },

  // ---------------------------------------------------------------- the sky
  /** the sky's own drawing: its colours from the horizon up, the sun, the moon and the stars as the clock and its Sky say, clouds,
      or its Sky's six pictures */
  drawSky(top, hor, gnd, ex) {
    const W = World, th = this.theme || {}, sky = this.kids.find(k => k.c === 'Sky'), cl = this.kids.find(k => k.c === 'Clouds');
    if (!this.sky) this.makeSky();
    const u = this.skyU, body = !sky || sky.cb !== false;
    u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uGround.value.copy(hor).multiplyScalar(0.85);
    u.uSun.value.copy(this.sunV); u.uMoon.value.copy(this.moonV);
    u.uSunC.value.setRGB(1, 0.55, 0.22).lerp(new THREE.Color(1, 0.98, 0.92), clamp(this.sunV.y / 0.3, 0, 1));
    u.uDay.value = this.day; u.uDusk.value = this.dusk; u.uExp.value = ex;
    u.uBody.value.set(body ? (sky ? sky.sa : 21) * 0.00286 : 0, body ? (sky ? sky.ma : 11) * 0.0035 : 0);
    u.uStars.value = (sky ? sky.sc : 3000) / 20000;
    // (Clouds: Roblox's; without them, the ones this sky has always had, the map's own setting)
    if (cl) { u.uCl.value.set(cl.cv, clamp(cl.de * 1.357, 0, 1), cl.on !== false ? 1 : 0); u.uClC.value.set(cl.col); }
    else { u.uCl.value.set(0.5, 0.95, th.clouds !== false && !(this.pics && this.pics.on) ? 1 : 0); u.uClC.value.set('#ffffff'); }
    this.skyPics(sky);
    const T = (id, key) => { const t = id && id !== 'none' && typeof Inst !== 'undefined' ? Inst.threeTex(id) : null; u[key].value = t || this.white(); return t ? 1 : 0; };
    u.uTexOn.value.set(T(sky && sky.st, 'uSunT'), T(sky && sky.mt, 'uMoonT'));
  },
  white() {
    if (this.whiteT) return this.whiteT;
    const t = this.whiteT = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true;
    return t;
  },
  makeSky() {
    const u = this.skyU = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uClC: { value: new THREE.Color(1, 1, 1) },
      uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uTime: { value: 0 }, uCl: { value: new THREE.Vector3(0.5, 0.95, 1) },
      uDay: { value: 1 }, uDusk: { value: 0 }, uExp: { value: 1 }, uBody: { value: new THREE.Vector2(0.06, 0.04) }, uStars: { value: 0.15 }, uLin: { value: 0 },
      uBox: { value: null }, uBoxOn: { value: 0 }, uBoxM: { value: new THREE.Matrix3() }, uSunT: { value: this.white() }, uMoonT: { value: this.white() }, uTexOn: { value: new THREE.Vector2() }
    };
    for (const k of ['ltSun', 'ltAtC', 'ltAtD', 'ltAtm', 'ltAt2', 'ltHor', 'ltTop']) u[k] = this.u[k];
    const mat = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir;
        void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGround; uniform vec3 uSunC; uniform vec3 uClC; uniform vec3 uSun; uniform vec3 uMoon; uniform float uTime; uniform vec3 uCl;
        uniform float uDay; uniform float uDusk; uniform float uExp; uniform vec2 uBody; uniform float uStars; uniform float uLin; uniform samplerCube uBox; uniform float uBoxOn; uniform mat3 uBoxM;
        uniform sampler2D uSunT; uniform sampler2D uMoonT; uniform vec2 uTexOn;
        uniform vec3 ltSun; uniform vec4 ltAtm; uniform vec4 ltAt2; uniform vec3 ltAtC; uniform vec3 ltAtD; uniform vec3 ltHor; uniform vec3 ltTop;
        varying vec3 vDir;
        ${LitGL.air}
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
        // where d is on a picture as wide as r (radians) round c: 0 to 1 on it
        vec2 onto(vec3 d, vec3 c, float r) { vec3 x = normalize(cross(abs(c.y) > 0.99 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), c)), y = cross(c, x); float k = max(dot(d, c), 0.001); return vec2(-dot(d, x), dot(d, y)) / k / (2.0 * tan(r)) + 0.5; }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y, disc = 0.0;
          vec3 col;
          if (uBoxOn > 0.5) { vec3 q = uBoxM * d; col = pow(textureCube(uBox, vec3(-q.x, q.yz)).rgb, vec3(2.2)) * mix(0.02, 1.0, uDay); }
          else {
            col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
            float side = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz + vec2(1e-5)));
            col = mix(col, vec3(1.0, 0.33, 0.09), uDusk * side * side * exp(-max(h, 0.0) * 6.0) * 0.8);
            col = mix(col, uGround, smoothstep(0.0, -0.2, h));
          }
          float over = smoothstep(-0.03, 0.0, h), sd = max(dot(d, uSun), 0.0), sv = smoothstep(-0.12, 0.02, uSun.y) * over;
          // the stars: out at night
          if (uDay < 0.98 && uStars > 0.0) {
            vec3 p = d * 78.0, c = floor(p); float n = hash3(c);
            if (n > 1.0 - uStars) {
              vec3 o = (vec3(hash3(c + 7.1), hash3(c + 3.7), hash3(c + 11.3)) - 0.5) * 0.6;
              col += vec3(0.9, 0.95, 1.0) * smoothstep(0.13, 0.03, length(fract(p) - 0.5 - o)) * (0.25 + 0.75 * fract(n * 57.0)) * (1.0 - uDay) * over;
            }
          }
          if (uBody.y > 0.0) {
            float a = acos(clamp(dot(d, uMoon), -1.0, 1.0)), k = smoothstep(-0.12, 0.02, uMoon.y) * over * (1.0 - 0.85 * uDay);
            col += vec3(0.35, 0.45, 0.7) * exp(-a * 9.0) * 0.12 * k;
            if (uTexOn.y > 0.5) { vec2 q = onto(d, uMoon, uBody.y * 1.6); if (a < 1.4 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { vec4 t = texture2D(uMoonT, q); col = mix(col, pow(t.rgb, vec3(2.2)), t.a * k); } }
            else { vec2 q = onto(d, uMoon, uBody.y); col = mix(col, vec3(0.80, 0.84, 0.92) * (0.72 + 0.4 * fbm(q * 5.0 + 3.0)), (1.0 - smoothstep(uBody.y * 0.9, uBody.y, a)) * k); }
          }
          if (uBody.x > 0.0) {
            float a = acos(clamp(dot(d, uSun), -1.0, 1.0));
            col += vec3(1.0, 0.9, 0.7) * uSunC * pow(sd, 6.0) * 0.12 * sv;
            col += vec3(1.0, 0.95, 0.85) * uSunC * pow(sd, 120.0) * 0.8 * sv;
            if (uTexOn.x > 0.5) { vec2 q = onto(d, uSun, uBody.x * 3.05); if (a < 1.4 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { vec4 t = texture2D(uSunT, q); col = mix(col, pow(t.rgb, vec3(2.2)) * 1.3, t.a * sv); } }
            else { disc = (1.0 - smoothstep(uBody.x * 0.67, uBody.x, a)) * sv; col = mix(col, uSunC * 1.6, disc); }
          }
          if (h > 0.0 && uCl.z > 0.0) {
            vec2 uv = d.xz / (h + 0.18) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
            float base = fbm(uv * 1.3);
            float detail = fbm(uv * 4.2 + 3.1);
            float dens = base * 0.8 + detail * 0.3, from = 0.55 + (0.5 - uCl.x) * 0.75;
            float m = smoothstep(from, from + 0.2, dens) * smoothstep(0.03, 0.25, h);
            float lit = clamp(0.55 + (dens - from) * 1.6 + pow(sd, 3.0) * 0.35, 0.0, 1.0);
            vec3 cc = mix(vec3(0.62, 0.68, 0.78), vec3(1.05, 1.04, 1.02), lit) * uClC;
            cc = mix(cc * vec3(0.025, 0.03, 0.045), cc, uDay); cc = mix(cc, cc * vec3(1.15, 0.62, 0.42), uDusk * 0.75);
            col = mix(col, cc, m * uCl.y);
          }
          gl_FragColor = vec4(col * uExp, 1.0);
          #include <encodings_fragment>
          gl_FragColor.a = uLin > 0.5 ? 1.0 : disc;          // (0: the sky, for the BloomEffect and the SunRaysEffect; the screen has no use for it)
          if (ltAt2.x > 0.0) { vec3 a = ltAir(d); gl_FragColor.rgb = mix(gl_FragColor.rgb, uLin > 0.5 ? pow(clamp(a, 0.0, 1.0), vec3(2.2)) : a, ltHazeAt(h)); }
        }`
    });
    this.skyMat = mat;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    World.scene.add(this.sky);
    u.uBox.value = this.blankBox();
  },
  blankBox() {
    const c = document.createElement('canvas'); c.width = c.height = 1;
    const t = new THREE.CubeTexture([c, c, c, c, c, c]); t.needsUpdate = true;
    return t;
  },
  /** a Sky's six pictures (any of them): a cube, its Front toward -Z and its Right toward +X as Roblox's, its Up over its Front.
      One it hasn't is the sky's own colour there. Their average is the light the sky gives */
  skyPics(sky) {
    const u = this.skyU, ids = sky ? ['lf', 'rt', 'up', 'dn', 'bk', 'ft'].map(k => sky[k]) : [], any = ids.some(x => x && x !== 'none');
    if (sky) { const m = partRot(sky.so); if (m) u.uBoxM.value.set(m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]); else u.uBoxM.value.identity(); }
    if (!any || typeof Inst === 'undefined') { if (this.pics) { this.pics = null; u.uBoxOn.value = 0; } return; }
    const key = ids.join();
    if (this.pics && this.pics.key === key) { u.uBoxOn.value = this.pics.ok ? 1 : 0; return; }
    const P = this.pics = { key, on: true, ok: false, avg: [], hor: null };
    const im = ids.map(id => (id && id !== 'none' ? Inst.image(id) : null));
    const wait = () => {
      if (this.pics !== P) return;
      if (im.some(i => i && !(i.complete ? i.naturalWidth || i.width : i.width) && !i.failed) && (P.tries = (P.tries || 0) + 1) < 60) { setTimeout(wait, 150); return; }
      const S = Math.min(1024, Math.max(256, ...im.map(i => (i && (i.naturalWidth || i.width)) || 0))), faces = [];
      for (let f = 0; f < 6; f++) {
        const c = document.createElement('canvas'); c.width = c.height = S;
        const g = c.getContext('2d'), th = this.theme || {}, i = im[f];
        if (f === 2 || f === 3) { g.translate(S, S); g.rotate(Math.PI); }          // (a cube's own up and down are the other way round)
        const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, th.skyTop || '#5aa7ff'); gr.addColorStop(0.5, th.skyHorizon || '#d6ecff');
        g.fillStyle = f === 2 ? th.skyTop || '#5aa7ff' : f === 3 ? th.skyHorizon || '#d6ecff' : gr; g.fillRect(0, 0, S, S);
        if (i) try { g.drawImage(i, 0, 0, S, S); } catch (e) { /* (not there: the sky's colour) */ }
        faces.push(c);
      }
      const t = new THREE.CubeTexture(faces); t.needsUpdate = true;
      const s = document.createElement('canvas'); s.width = s.height = 8; const sg = s.getContext('2d', { willReadFrequently: true });
      const mean = (c, y0, y1) => { sg.clearRect(0, 0, 8, 8); sg.drawImage(c, 0, 0, 8, 8); const d = sg.getImageData(0, y0, 8, y1 - y0).data, o = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) o[i % 4] += (d[i] / 255) ** 2.2; return new THREE.Color(...o.map(v => v / (d.length / 4))); };
      // (avg as the light's own sides: +x, -x, up, down, +z, -z; the cube's x is the other way round)
      P.avg = [mean(faces[1], 0, 8), mean(faces[0], 0, 8), mean(faces[2], 0, 8), mean(faces[3], 0, 8), mean(faces[4], 0, 8), mean(faces[5], 0, 8)];
      P.hor = [0, 1, 4, 5].reduce((c, f) => c.add(mean(faces[f], 3, 5)), new THREE.Color(0, 0, 0)).multiplyScalar(0.25);
      if (u.uBox.value) u.uBox.value.dispose();
      u.uBox.value = t; P.ok = true; u.uBoxOn.value = 1;
      this.apply();
    };
    wait();
  },

  // ---------------------------------------------------------------- how much sky each place sees
  /** the map's solid parts, changed (World.setBoxes): list as World draws them. In the Map Studio a moment after the last
      change, a little each frame (update), so a big map doesn't stop at every edit */
  changed(list) {
    this.list = list; this.tilesDue = true;
    this.voxJob = null;
    if (typeof Studio !== 'undefined' && Studio.on && !Studio.testing && this.voxTex) this.voxAt = performance.now() + 140;
    else this.voxels();
  },
  voxels() {
    this.voxAt = 0; this.voxJob = null;
    if (!World.renderer.capabilities.isWebGL2) return;
    for (const w = this.voxWork(); !w.next().done;);
  },
  /** a coarse picture of the map, cells 1 unit (2 studs) or more: how much of the sky each sees past the parts over and round it (1:
      all of it). Down from the top a layer at a time, nine ways to look up: each cell sees what the cell that way above it sees, less
      what stands in that one. (It stops now and then for the frame to go on: voxJob) */
  * voxWork() {
    const u = this.u, list = this.list || [];
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    const solid = [];
    for (const b of list) {
      const pr = b.pr !== undefined ? b.pr : partProps(b);
      if (partTr(b, pr) > 0.5 || (pr && pr.cs === 0) || b[7] === 'neon' || b[7] === 'ceilLight' || b[7] === 'field') continue;
      let hx = b[3] / 2, hy = b[4] / 2, hz = b[5] / 2;
      const m = b.rm;
      if (m) { const a = hx, c = hy, d = hz; hx = Math.abs(m[0]) * a + Math.abs(m[1]) * c + Math.abs(m[2]) * d; hy = Math.abs(m[3]) * a + Math.abs(m[4]) * c + Math.abs(m[5]) * d; hz = Math.abs(m[6]) * a + Math.abs(m[7]) * c + Math.abs(m[8]) * d; }
      if (b[1] + hy < -4 || b[1] - hy > 300 || Math.abs(b[0]) > 1500 || Math.abs(b[2]) > 1500) continue;
      solid.push([b, hx, hy, hz]);
      if (b[1] + hy < 0.3 && b[4] < 1.2) continue;          // (a floor on the ground: nothing's under it, it needn't make the picture bigger)
      x0 = Math.min(x0, b[0] - hx); x1 = Math.max(x1, b[0] + hx); y1 = Math.max(y1, b[1] + hy); z0 = Math.min(z0, b[2] - hz); z1 = Math.max(z1, b[2] + hz); y0 = Math.min(y0, b[1] - hy);
    }
    if (!Number.isFinite(x0)) { u.ltVoxN.value = 0; return; }
    y0 = Math.min(0, Math.max(y0, -4));
    let c = 1;
    const cells = k => (Math.ceil((x1 - x0) / k) + 4) * (Math.ceil((y1 - y0) / k) + 3) * (Math.ceil((z1 - z0) / k) + 4);
    while (cells(c) > 170000 && c < 16) c *= 1.12;
    const nx = Math.ceil((x1 - x0) / c) + 4, ny = Math.ceil((y1 - y0) / c) + 3, nz = Math.ceil((z1 - z0) / c) + 4, L = nx * nz, N = L * ny;
    const ax = x0 - 2 * c, ay = y0 - c * 0.5, az = z0 - 2 * c;
    // what stands in each cell, seen from above, from the x side, from the z side (0 open to 1 closed)
    const T = [new Float32Array(N).fill(1), new Float32Array(N).fill(1), new Float32Array(N).fill(1)];
    // where in its cell a wall across it stands, across x, y and z (0: none; 1 to 255: from its low side to its high one)
    const wall = new Uint8Array(N * 4);
    for (const [b, hx, hy, hz] of solid) {
      const i0 = Math.max(0, Math.floor((b[0] - hx - ax) / c)), i1 = Math.min(nx - 1, Math.floor((b[0] + hx - ax - 1e-4) / c));
      const j0 = Math.max(0, Math.floor((b[1] - hy - ay) / c)), j1 = Math.min(ny - 1, Math.floor((b[1] + hy - ay - 1e-4) / c));
      const k0 = Math.max(0, Math.floor((b[2] - hz - az) / c)), k1 = Math.min(nz - 1, Math.floor((b[2] + hz - az - 1e-4) / c));
      // (turned by quarters: its box is what it is)
      const m = b.rm && b.rm.every(v => Math.abs(v) < 0.01 || Math.abs(v) > 0.99) ? null : b.rm, sx = b[3] / 2 + c * 0.35, sy = b[4] / 2 + c * 0.35, sz = b[5] / 2 + c * 0.35;
      const over = (lo, a, h, i) => Math.min(1, (Math.min(a + h, lo + (i + 1) * c) - Math.max(a - h, lo + i * c)) / c);
      for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        let fx = 1, fy = 1, fz = 1;
        if (m) {
          const dx = ax + (i + 0.5) * c - b[0], dy = ay + (j + 0.5) * c - b[1], dz = az + (k + 0.5) * c - b[2];
          if (Math.abs(dx * m[0] + dy * m[3] + dz * m[6]) > sx || Math.abs(dx * m[1] + dy * m[4] + dz * m[7]) > sy || Math.abs(dx * m[2] + dy * m[5] + dz * m[8]) > sz) continue;
        } else { fx = over(ax, b[0], hx, i); fy = over(ay, b[1], hy, j); fz = over(az, b[2], hz, k); }
        const q = j * L + k * nx + i;
        if (!m) {
          // (one that covers some of the cell that way and goes on past it both ways: not a post; and isn't all there is in it)
          const at = (a, h, lo, n) => 1 + Math.round(254 * clamp((Math.max(a - h, lo + n * c) + Math.min(a + h, lo + (n + 1) * c)) / 2 / c - lo / c - n, 0, 1));
          const X = hx > c * 0.75, Y = hy > c * 0.75, Z = hz > c * 0.75;
          if (Y && Z && fy * fz > 0.12 && fx < 0.98) wall[q * 4] = at(b[0], hx, ax, i);
          if (X && Z && fx * fz > 0.12 && fy < 0.98) wall[q * 4 + 1] = at(b[1], hy, ay, j);
          if (X && Y && fx * fy > 0.12 && fz < 0.98) wall[q * 4 + 2] = at(b[2], hz, az, k);
        }
        T[0][q] *= 1 - fx * fz; T[1][q] *= 1 - fy * fz; T[2][q] *= 1 - fx * fy;
      }
    }
    yield;
    const out = new Float32Array(N), [T0, T1, T2] = T, B = new Float32Array(N);
    let sum = 0;
    for (let w = 0; w < 9; w++) {
      const t = w === 0 ? 0 : w < 5 ? 0.7 : 1.9, a = w === 0 ? 0 : (w - 1) * Math.PI / 2 + (w > 4 ? Math.PI / 4 : 0.2), ox = Math.cos(a) * t, oz = Math.sin(a) * t, k = w === 0 ? 1.1 : w < 5 ? 1 : 0.75;
      const wx = Math.abs(ox), wz = Math.abs(oz);
      sum += k;
      // (what gets through each cell that way: less the shadow of what stands in it, on the cell's own floor)
      for (let i = 0; i < N; i++) { const b = T0[i] - wx * (1 - T1[i]) - wz * (1 - T2[i]); B[i] = b > 0 ? b : 0; }
      let up = new Float32Array(L).fill(1), cur = new Float32Array(L);
      const fi = Math.floor(ox), fk = Math.floor(oz), rx = ox - fi, rz = oz - fk;
      const block = (q, i, kk) => (i < 0 || kk < 0 || i >= nx || kk >= nz ? 1 : B[q + kk * nx + i]);
      const G = [0, 1, 2, 3].map(s => [fi + (s & 1), fk + (s >> 1), ((s & 1) ? rx : 1 - rx) * ((s >> 1) ? rz : 1 - rz)]).filter(g => g[2] > 1e-3);
      for (let j = ny - 1; j >= 0; j--) {
        const here = j * L, above = (j + 1) * L;
        for (let kk = 0; kk < nz; kk++) for (let i = 0; i < nx; i++) {
          let v;
          if (j === ny - 1) v = 1;
          else {
            v = 0;
            for (let s = 0; s < G.length; s++) {
              const ii = i + G[s][0], k2 = kk + G[s][1], g = G[s][2];
              if (ii < 0 || k2 < 0 || ii >= nx || k2 >= nz) { v += g; continue; }
              const c0 = k2 * nx + ii;
              v += g * up[c0] * B[above + c0];
            }
            if (t > 1 && v > 0) v *= block(here, Math.round(i + ox * 0.4), Math.round(kk + oz * 0.4)) * block(above, Math.round(i + ox * 0.6), Math.round(kk + oz * 0.6));       // (a flat look passes through the cells between too)
          }
          cur[kk * nx + i] = v; out[here + kk * nx + i] += v * k;
        }
        const s = up; up = cur; cur = s;
        if (j % 4 === 0) yield;
      }
    }
    const data = new Uint8Array(N * 2), op = new Float32Array(N);
    for (let i = 0; i < N; i++) { op[i] = Math.min(T0[i], T1[i], T2[i]); out[i] = clamp(out[i] / sum, 0, 1); }
    yield;
    for (let j = 0, i = 0; j < ny; yield, j++) for (let k = 0; k < nz; k++) for (let x = 0; x < nx; x++, i++) {
      let v = out[i];
      const o = op[i];
      if (o < 0.9) {          // (with a wall in it, a thin one too: as dark as the darkest beside it, or a room's corners would glow)
        let m = 2;
        for (let b = -1; b < 2; b++) for (let c2 = -1; c2 < 2; c2++) for (let a = -1; a < 2; a++) {
          const X = x + a, Y = j + b, Z = k + c2;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
          const q = Y * L + Z * nx + X;
          if (op[q] >= 0.5 && op[q] > o + 0.05 && out[q] < m) m = out[q];
        }
        if (m < 2) v = m;
      }
      const w = Math.max(0.02, o);
      data[i * 2] = Math.round(v * w * 255); data[i * 2 + 1] = Math.round(w * 255);
    }
    if (this.voxTex) { this.voxTex.dispose(); this.wallTex.dispose(); }
    // (the picture's rows: x, then z, then y up)
    const t = this.voxTex = new THREE.DataTexture3D(data, nx, nz, ny);
    t.format = THREE.RGFormat; t.internalFormat = 'RG8'; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const t2 = this.wallTex = new THREE.DataTexture3D(wall, nx, nz, ny);
    t2.format = THREE.RGBAFormat; t2.type = THREE.UnsignedByteType; t2.minFilter = t2.magFilter = THREE.NearestFilter; t2.needsUpdate = true;
    u.ltVox.value = t; u.ltWall.value = t2; u.ltVoxA.value.set(ax, ay, az); u.ltVoxB.value.set(1 / (nx * c), 1 / (ny * c), 1 / (nz * c)); u.ltVoxN.value = c;
  },

  // ---------------------------------------------------------------- the lights in parts
  /** a light: { ty 0 PointLight 1 SpotLight 2 SurfaceLight, o (the Object3D it's on: it lights along its -Z), col, br, rg (units), an
      (degrees), w, h (a SurfaceLight's half sizes), sh } */
  add(l) { this.lights.push(l); this.pick = 0; this.tilesDue = true; return l; },
  clearLights() { this.lights = []; this.pick = 0; this.tilesDue = true; },
  /** those of one part (of: instances.js) */
  dropLights(of) { if (!this.lights.some(l => l.of === of)) return; this.lights = this.lights.filter(l => l.of !== of); if (this.near) this.near = this.near.filter(l => l.of !== of); this.pick = 0; this.tilesDue = true; },
  _v: new THREE.Vector3(), _q: new THREE.Quaternion(), _s: new THREE.Vector3(),
  /** the nearest lights, as the shaders read them */
  pickLights(cam) {
    const u = this.u, q = Settings.data.quality, most = Math.ceil((q === 'low' ? 8 : q === 'high' ? LIT_MAX : 16) * (this.p.pq === false ? 0.5 : 1)), V = this._v;
    if (!this.lights.length) { u.ltN.value = 0; return; }
    const now = performance.now();
    if (!this.near || now > this.pick) {
      this.pick = now + 200;
      const at = cam.position;
      for (const l of this.lights) { l.o.updateWorldMatrix(true, false); V.setFromMatrixPosition(l.o.matrixWorld); l.d = V.distanceTo(at) - l.rg; }
      this.near = this.lights.filter(l => l.br > 0 && l.d < cam.far).sort((a, b) => a.d - b.d).slice(0, most);
      this.tileOrder();
    }
    const A = u.ltL.value;
    let n = 0;
    for (const l of this.near) {
      if (l.moves) l.o.updateWorldMatrix(true, false);
      const m = l.o.matrixWorld.elements, i = n * 5;
      A[i].set(m[12], m[13], m[14], l.ty + 4 * ((l.tile === undefined ? -1 : l.tile) + 1));
      A[i + 1].set(l.col.r * l.br, l.col.g * l.br, l.col.b * l.br, l.rg);
      if (l.ty) {
        const k = 1 / Math.hypot(m[8], m[9], m[10]);
        A[i + 2].set(-m[8] * k, -m[9] * k, -m[10] * k, Math.cos(clamp(l.an, 1, 178) * Math.PI / 360));
        if (l.ty === 2) {
          const r = 1 / Math.hypot(m[0], m[1], m[2]), t = 1 / Math.hypot(m[4], m[5], m[6]);
          A[i + 3].set(m[0] * r, m[1] * r, m[2] * r, l.w); A[i + 4].set(m[4] * t, m[5] * t, m[6] * t, l.h);
        }
      }
      n++;
    }
    u.ltN.value = n;
  },
  /** which lights have their shadow pictures: the nearest with Shadows on, as many as there are tiles */
  tileOrder() {
    const most = Math.floor((LIT_ATLAS / LIT_TILE) ** 2 / 6), low = this.shadows === false || !World.renderer.capabilities.isWebGL2 || !(QUALITY[Settings.data.quality] || QUALITY.medium).shadows;
    const want = low ? [] : this.near.filter(l => l.sh).slice(0, most), free = [];
    for (const l of this.lights) if (l.tile !== undefined && !want.includes(l)) { l.tile = undefined; l.drawn = false; }
    for (let i = 0; i < most; i++) if (!this.lights.some(l => l.tile === i * 6)) free.push(i * 6);
    for (const l of want) if (l.tile === undefined) { l.tile = free.shift(); l.drawn = false; }
  },
  /** the lights' shadow pictures: the map's parts seen from each light, six ways round, drawn when a part or a light changed */
  tiles() {
    const r = World.renderer, u = this.u, need = (this.near || []).filter(l => l.tile !== undefined && (this.tilesDue || !l.drawn || (l.moves && (l.age = (l.age || 0) + 1) % 6 === 0)));
    this.tilesDue = false;
    if (!need.length) return;
    if (!this.tileRt) {
      this.tileRt = new THREE.WebGLRenderTarget(LIT_ATLAS, LIT_ATLAS, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      this.tileCam = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
      this.tileCam.layers.set(2);
      this.tileMat = new THREE.ShaderMaterial({ uniforms: { uP: { value: new THREE.Vector3() }, uR: { value: 1 } }, side: THREE.FrontSide,
        vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: '#include <packing>\nuniform vec3 uP; uniform float uR; varying vec3 vW; void main() { gl_FragColor = packDepthToRGBA(min(length(vW - uP) / uR, 0.9999)); }' });
      World.sun.layers.enable(2);
    }
    const rt = this.tileRt, cam = this.tileCam, sc = World.scene, M = this.tileMat, sm = r.shadowMap, au = sm.autoUpdate, ov = sc.overrideMaterial, V = this._v, per = LIT_ATLAS / LIT_TILE;
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), tm = r.toneMapping;
    sm.autoUpdate = false; sc.overrideMaterial = M; r.setClearColor(0xffffff, 1);
    const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const l of need) {
      l.o.updateWorldMatrix(true, false);
      const m = l.o.matrixWorld.elements;
      V.set(m[12], m[13], m[14]);
      M.uniforms.uP.value.copy(V); M.uniforms.uR.value = l.rg;
      cam.position.copy(V); cam.far = l.rg * 1.8; cam.updateProjectionMatrix();
      for (let f = 0; f < 6; f++) {
        const i = l.tile + f, x = (i % per) * LIT_TILE, y = Math.floor(i / per) * LIT_TILE;
        // (a SpotLight's: the sides its cone doesn't reach stay as they were, nothing looks there)
        if (f < 2 || f > 3) cam.up.set(0, 1, 0); else cam.up.set(0, 0, 1);
        cam.lookAt(V.x + D[f][0], V.y + D[f][1], V.z + D[f][2]);
        rt.viewport.set(x, y, LIT_TILE, LIT_TILE); rt.scissor.set(x, y, LIT_TILE, LIT_TILE); rt.scissorTest = true;
        r.setRenderTarget(rt); r.clear(true, true, false); r.render(sc, cam);
      }
      l.drawn = true;
    }
    r.setRenderTarget(null); r.setClearColor(cc, ca); r.toneMapping = tm;
    sc.overrideMaterial = ov; sm.autoUpdate = au;
    u.ltTiles.value = rt.texture;
  },

  // ---------------------------------------------------------------- each frame
  update(dt) {
    if (!this.sky) return;
    this.sky.position.copy(World.camera.position);
    this.skyU.uTime.value += dt || 0;
    if (this.voxAt && performance.now() > this.voxAt) { this.voxAt = 0; if (World.renderer.capabilities.isWebGL2) this.voxJob = this.voxWork(); }
    if (this.voxJob) { const till = performance.now() + 4; while (this.voxJob && performance.now() < till) if (this.voxJob.next().done) this.voxJob = null; }
    if (this.envDue && performance.now() > (this.envAt || 0)) { this.envDue = false; this.envAt = performance.now() + 400; World.paintEnv(); }
  },
  /** the world's about to be drawn from cam: the shaders' light on */
  begin(cam) {
    const u = this.u, r = World.renderer;
    if (!this.sky) return;
    cam.updateMatrixWorld();
    this.pickLights(cam);
    if (this.near && this.near.length) this.tiles();
    u.ltEye.value.setFromMatrixPosition(cam.matrixWorld);
    u.ltCam.value.setFromMatrix4(cam.matrixWorld);
    u.ltOn.value = 1;
    this.exp0 = r.toneMappingExposure;
    r.toneMappingExposure = this.exp0 * u.ltExp.value;
  },
  end() {
    if (!this.u.ltOn.value) return;
    this.u.ltOn.value = 0;
    World.renderer.toneMappingExposure = this.exp0;
  }
};
Lighting.patch();
