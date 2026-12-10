import * as THREE from 'three'

// Semua objek memakai material toon. Gaya "lukisan hangat" (ala film animasi) dipasang sekali
// di prototype MeshToonMaterial, jadi berlaku untuk SEMUA material toon (termasuk JSX & clone):
// - ramp cahaya lembut, bayangan bernada biru-ungu (bukan abu), sisi terang sedikit keemasan
// - sapuan kuas halus (noise world-space) di warna dasar
// - rim light hangat di tepi benda
// - "tembus pandang" berpola dither untuk benda di antara kamera dan pemain (pohon, atap)
let ramp: THREE.DataTexture | null = null
function gradient() {
  if (ramp) return ramp
  const v = [96, 98, 108, 150, 222, 242, 252, 255]
  const data = new Uint8Array(v.flatMap((x) => [x, x, x, 255]))
  ramp = new THREE.DataTexture(data, v.length, 1, THREE.RGBAFormat)
  ramp.minFilter = ramp.magFilter = THREE.LinearFilter
  ramp.needsUpdate = true
  return ramp
}

// ramp halus untuk kulit wajah: transisi terang-gelap panjang, tanpa garis bayangan keras
let rampSoft: THREE.DataTexture | null = null
function gradientSoft() {
  if (rampSoft) return rampSoft
  const v = [168, 178, 190, 202, 214, 225, 234, 242, 248, 252, 255, 255]
  const data = new Uint8Array(v.flatMap((x) => [x, x, x, 255]))
  rampSoft = new THREE.DataTexture(data, v.length, 1, THREE.RGBAFormat)
  rampSoft.minFilter = rampSoft.magFilter = THREE.LinearFilter
  rampSoft.needsUpdate = true
  return rampSoft
}

// uniform bersama, diperbarui tiap frame oleh Stage
export const PAINT = {
  uPlayer: { value: new THREE.Vector3(0, -99, 0) },
  uCut: { value: 0 },
  uRim: { value: new THREE.Color('#ffd9a8') },
  uShade: { value: new THREE.Color().setRGB(0.8, 0.84, 1.03, THREE.LinearSRGBColorSpace) }, // pengali warna bayangan
  uWindT: { value: 0 }, // jam angin (dedaunan bergoyang), diperbarui Stage tiap frame
  uCloud: { value: 0 }, // kekuatan bayangan awan yang berjalan di atas pulau (0 di dalam rumah)
}

const PARS = /* glsl */ `
uniform vec3 uPlayer;
uniform float uCut;
uniform vec3 uRim;
uniform vec3 uShade;
uniform float uWindT;
uniform float uCloud;
varying vec3 vWPos;
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`

const CUT = /* glsl */ `if ( uCut > 0.5 && vWPos.y > 0.3 ) {
		vec3 ab = uPlayer - cameraPosition;
		float L = length( ab );
		vec3 dir = ab / L;
		float t = dot( vWPos - cameraPosition, dir );
		if ( t > 0.2 && t < L - 1.7 ) {
			float rad = mix( 0.7, 1.35, t / L );
			float r = length( vWPos - cameraPosition - dir * t );
			float k = smoothstep( rad, rad * 0.55, r );
			float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			if ( ign < k * 0.88 ) discard;
		}
	}`

function paint(this: THREE.MeshToonMaterial, shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, PAINT)
  const cut = !this.userData.noCut
  // permukaan "bersih" (tokoh, kain, papan cat): tanpa sapuan noise supaya tidak tampak kotor
  const clean = !!this.userData.clean
  const wind = (this.userData.wind as number | undefined) ?? 0
  const WIND = wind
    ? `vec4 mvPosition = vec4( transformed, 1.0 );
	vec3 ib = vec3( 0.0 );
	#ifdef USE_INSTANCING
		mvPosition = instanceMatrix * mvPosition;
		ib = instanceMatrix[3].xyz;
	#endif
	float wh = max( 0.0, mvPosition.y - ib.y );
	vec3 wb = ( modelMatrix * vec4( ib, 1.0 ) ).xyz;
	float wg = 0.6 + 0.4 * sin( uWindT * 0.45 - wb.x * 0.08 - wb.z * 0.05 );
	mvPosition.x += sin( uWindT * 1.6 + wb.x * 0.7 + wb.z * 0.4 + wh * 0.6 ) * wh * ${wind.toFixed(4)} * wg;
	mvPosition.z += cos( uWindT * 1.2 + wb.z * 0.6 + wh * 0.5 ) * wh * ${(wind * 0.6).toFixed(4)} * wg;
	mvPosition = modelViewMatrix * mvPosition;
	gl_Position = projectionMatrix * mvPosition;`
    : '#include <project_vertex>'
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uWindT;')
    .replace(
      '#include <project_vertex>',
      `${WIND}
	vec4 pw = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		pw = instanceMatrix * pw;
	#endif
	vWPos = ( modelMatrix * pw ).xyz;`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + PARS)
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
	${
    cut
      ? CUT
      : ''
  }`,
    )
    .replace(
      '#include <color_fragment>',
      clean
        ? '#include <color_fragment>'
        : `#include <color_fragment>
	float bn = pNoise( vWPos.xz * 1.6 + vWPos.y * 0.8 ) * 0.6 + pNoise( vWPos.xz * 5.5 - vWPos.y * 2.7 ) * 0.4;
	diffuseColor.rgb *= 0.965 + bn * 0.065;`,
    )
    .replace(
      '#include <opaque_fragment>',
      `float dLum = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) + 1e-3;
	float oLum = dot( outgoingLight - totalEmissiveRadiance, vec3( 0.299, 0.587, 0.114 ) );
	float lit = clamp( oLum / dLum, 0.0, 2.0 );
	float sh = 1.0 - smoothstep( 0.7, 1.1, lit );
	// bayangan bernada dingin, sisi terang bernada hangat
	outgoingLight *= mix( vec3( 1.035, 1.0, 0.94 ), uShade, sh * 0.85 );
	// bayangan awan lembut yang bergerak perlahan melintasi pulau
	if ( uCloud > 0.001 ) {
		vec2 cp = vWPos.xz * 0.035 + vec2( uWindT * 0.012, uWindT * 0.006 );
		float cn = pNoise( cp ) * 0.65 + pNoise( cp * 2.3 + 4.0 ) * 0.35;
		outgoingLight *= 1.0 - smoothstep( 0.52, 0.7, cn ) * 0.16 * uCloud;
	}
	float rim = pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 3.0 );
	outgoingLight += rim * uRim * diffuseColor.rgb * 0.32 * ( 1.0 - sh * 0.6 );
	#include <opaque_fragment>`,
    )
}
THREE.MeshToonMaterial.prototype.onBeforeCompile = paint

// garis tepi karakter (MeshBasic) ikut tembus pandang seperti badannya
export function cuttable(m: THREE.MeshBasicMaterial) {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, PAINT)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
	vec4 pw = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		pw = instanceMatrix * pw;
	#endif
	vWPos = ( modelMatrix * pw ).xyz;`,
    )
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT)
  }
  m.customProgramCacheKey = () => 'inkcut'
  return m
}
THREE.MeshToonMaterial.prototype.customProgramCacheKey = function (this: THREE.MeshToonMaterial) {
  return 'paint3' + (this.userData.noCut ? 'n' : '') + (this.userData.clean ? 'c' : '') + (this.userData.wind ? 'w' + this.userData.wind : '')
}

const cache = new Map<string, THREE.MeshToonMaterial>()
export function toon(color: string, opts: { emissive?: string; transparent?: boolean; opacity?: number } = {}) {
  const key = color + JSON.stringify(opts)
  let m = cache.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient() })
    if (opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive)
      m.emissiveIntensity = 0.9
    }
    if (opts.transparent) {
      m.transparent = true
      m.opacity = opts.opacity ?? 1
      m.depthWrite = false
    }
    cache.set(key, m)
  }
  return m
}

// Material toon berbayang lembut (kulit & wajah tokoh utama)
const softCache = new Map<string, THREE.MeshToonMaterial>()
export function toonSoft(color: string, glow = 0) {
  const key = color + glow
  let m = softCache.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradientSoft() })
    m.userData.clean = true
    // sedikit cahaya dari dalam supaya kulit tetap hangat & bening di sisi gelap
    if (glow) {
      m.emissive = new THREE.Color(color)
      m.emissiveIntensity = glow
    }
    softCache.set(key, m)
  }
  return m
}

// Material toon bersih untuk tokoh & kain: ramp tiga tingkat yang lembut, tanpa noise sapuan.
let rampClean: THREE.DataTexture | null = null
function gradientClean() {
  if (rampClean) return rampClean
  const v = [150, 156, 166, 196, 232, 246, 252, 255, 255, 255]
  const data = new Uint8Array(v.flatMap((x) => [x, x, x, 255]))
  rampClean = new THREE.DataTexture(data, v.length, 1, THREE.RGBAFormat)
  rampClean.minFilter = rampClean.magFilter = THREE.LinearFilter
  rampClean.needsUpdate = true
  return rampClean
}
const cleanCache = new Map<string, THREE.MeshToonMaterial>()
export function toonClean(color: string, opts: { soft?: boolean; glow?: number; side?: THREE.Side; map?: THREE.Texture } = {}) {
  const key = color + (opts.soft ? 's' : '') + (opts.glow ?? 0) + (opts.side ?? 0) + (opts.map?.uuid ?? '')
  let m = cleanCache.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: opts.soft ? gradientSoft() : gradientClean(), side: opts.side ?? THREE.FrontSide, map: opts.map ?? null })
    m.userData.clean = true
    if (opts.glow) {
      m.emissive = new THREE.Color(color)
      m.emissiveIntensity = opts.glow
    }
    cleanCache.set(key, m)
  }
  return m
}

// Material dedaunan yang tertiup angin (pohon, semak, sulur, bunga). k = meter goyang per meter tinggi.
const windCache = new Map<string, THREE.MeshToonMaterial>()
export function toonWind(color: string, k = 0.02, clean = false, map?: THREE.Texture) {
  const key = color + k + clean + (map?.uuid ?? '')
  let m = windCache.get(key)
  if (!m) {
    m = (map ? toonMap(map, color) : new THREE.MeshToonMaterial({ color, gradientMap: clean ? gradientClean() : gradient() }))
    m.userData.wind = k
    if (clean) m.userData.clean = true
    windCache.set(key, m)
  }
  return m
}

// Material toon dengan warna per-vertex (tebing, pantai, bukit).
let vc: THREE.MeshToonMaterial | null = null
export function toonVC() {
  if (!vc) vc = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient() })
  return vc
}

// Material toon dengan tekstur (rumput, lantai kayu) — tidak di-cache.
export function toonMap(map: THREE.Texture, color = '#ffffff') {
  return new THREE.MeshToonMaterial({ color, map, gradientMap: gradient() })
}

// Rumput bertekstur halus: bercak terang/gelap + helai kecil.
export function grassCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  x.fillStyle = '#95c262'
  x.fillRect(0, 0, 256, 256)
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 26; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(178,210,96,.3)' : 'rgba(88,129,87,.2)'
    const px = r() * 256
    const py = r() * 256
    const rad = 14 + r() * 30
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      x.beginPath()
      x.ellipse(px + ox, py + oy, rad, rad * 0.7, 0, 0, Math.PI * 2)
      x.fill()
    }
  }
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = r() < 0.6 ? 'rgba(88,135,80,.45)' : 'rgba(214,232,150,.55)'
    x.lineWidth = 1.5
    const px = r() * 256
    const py = r() * 256
    x.beginPath()
    x.moveTo(px, py)
    x.lineTo(px + (r() - 0.5) * 3, py - 3 - r() * 4)
    x.stroke()
  }
  return c
}

// Jalan tanah padat dengan kerikil kecil.
export function pathCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = '#e8cfa4'
  x.fillRect(0, 0, 128, 128)
  let s = 11
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 70; i++) {
    x.fillStyle = r() < 0.4 ? 'rgba(192,133,82,.4)' : r() < 0.6 ? 'rgba(168,159,145,.55)' : 'rgba(255,248,231,.6)'
    x.beginPath()
    x.ellipse(r() * 128, r() * 128, 1 + r() * 2.2, 0.8 + r() * 1.6, r() * 3, 0, Math.PI * 2)
    x.fill()
  }
  return c
}

export function canvasTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Papan nama kayu bergaya buku cerita: papan bersudut bulat, serat kayu, tulisan bulat (Baloo 2).
export function signCanvas(text: string, bg = '#a67c52', fg = '#fff8e7') {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 160
  const x = c.getContext('2d')!
  x.fillStyle = bg
  x.beginPath()
  x.roundRect(6, 6, 500, 148, 30)
  x.fill()
  // serat kayu & sapuan cat
  let s = text.length * 97 + 13
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  x.save()
  x.clip()
  for (let i = 0; i < 16; i++) {
    x.strokeStyle = r() < 0.5 ? 'rgba(62,39,35,.14)' : 'rgba(255,240,210,.12)'
    x.lineWidth = 2 + r() * 4
    const y = 14 + r() * 132
    x.beginPath()
    x.moveTo(0, y)
    x.bezierCurveTo(170, y + (r() - 0.5) * 14, 340, y + (r() - 0.5) * 14, 512, y + (r() - 0.5) * 8)
    x.stroke()
  }
  x.restore()
  x.strokeStyle = '#3e2723'
  x.lineWidth = 8
  x.beginPath()
  x.roundRect(6, 6, 500, 148, 30)
  x.stroke()
  // paku kecil di kiri-kanan
  x.fillStyle = 'rgba(62,39,35,.55)'
  for (const px of [34, 478]) {
    x.beginPath()
    x.arc(px, 80, 7, 0, Math.PI * 2)
    x.fill()
  }
  x.font = '800 70px "Baloo 2", system-ui, sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineJoin = 'round'
  x.lineWidth = 10
  x.strokeStyle = 'rgba(62,39,35,.55)'
  x.strokeText(text, 256, 88, 400)
  x.fillStyle = fg
  x.fillText(text, 256, 88, 400)
  return c
}
