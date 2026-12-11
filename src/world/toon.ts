import * as THREE from 'three'

// Tone mapping Neutral bawaan mengurangi kanal terkecil ("toe" F90): warna jenuh kehilangan birunya dan
// jadi NEON (rumput #86c652 tampil #7db21d, terukur di screenshot iter1). Toe dihapus: warna cel tampil
// persis seperti di palet, kompresi highlight tetap ada. Berlaku untuk OutputPass & mode ringan.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment
  .replace('float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;', 'float offset = x * 0.0;')
  .replace('const float StartCompression = 0.8 - 0.04;', 'const float StartCompression = 0.86;')

// Semua objek memakai material toon. Gaya "lukisan hangat" (ala film animasi) dipasang sekali
// di prototype MeshToonMaterial, jadi berlaku untuk SEMUA material toon (termasuk JSX & clone):
// - ramp cahaya lembut, bayangan bernada biru-ungu (bukan abu), sisi terang sedikit keemasan
// - sapuan kuas halus (noise world-space) di warna dasar
// - rim light hangat di tepi benda
// - "tembus pandang" berpola dither untuk benda di antara kamera dan pemain (pohon, atap)
// Gaya "cel anime bersih" (pass 11 Des 2026): ramp tiga tingkat yang TEGAS — gelap / tengah / terang —
// dengan transisi sangat tipis (1 texel dari 64, jadi terminator tetap halus di layar, tidak bergerigi).
// x = dot(N,L)*0.5+0.5 → <0.47 bayangan, 0.5–0.6 pita tengah tipis (ciri cel anime), >0.63 terang.
function celRamp(levels: [number, number][], n = 64) {
  const data = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    let v = levels[0][1]
    for (const [at, val] of levels) if (x >= at) v = val
    const b = Math.round(v * 255)
    data.set([b, b, b, 255], i * 4)
  }
  const t = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
let ramp: THREE.DataTexture | null = null
function gradient() {
  if (ramp) return ramp
  ramp = celRamp([
    [0, 0.4],
    [0.48, 0.74],
    [0.6, 1],
  ])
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
  uShade: { value: new THREE.Color().setRGB(0.74, 0.86, 1.12, THREE.LinearSRGBColorSpace) }, // pengali warna bayangan (biru-ungu bersih, bukan abu)
  uWindT: { value: 0 }, // jam angin (dedaunan bergoyang), diperbarui Stage tiap frame
  uCloud: { value: 0 }, // kekuatan bayangan awan yang berjalan di atas pulau (0 di dalam rumah)
}

// Masker untuk pass garis tepi (Post.tsx), ditulis ke alpha framebuffer: dedaunan menulis 0.8
// supaya hanya siluetnya yang digaris. Harus 1 saat menggambar langsung ke kanvas (mode ringan),
// karena alpha kanvas terlihat oleh halaman.
export const INK_MASK = { value: 1 }
export const INK_NONE = { value: 1 } // tanpa garis sama sekali (helai rumput lebih tipis dari 1 px → garisnya jadi bintik)
export function setInkMask(on: boolean) {
  INK_MASK.value = on ? 0.8 : 1
  INK_NONE.value = on ? 0 : 1
}

const PARS = /* glsl */ `
uniform vec3 uPlayer;
uniform float uCut;
uniform vec3 uRim;
uniform vec3 uShade;
uniform float uSoft;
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
  // kelembutan bayangan per material (uniform, jadi tetap satu program): dunia 0, kain/rambut/kucing 0.5,
  // kulit 0.8 — wajah tidak jadi cokelat keruh saat matahari di belakang tokoh
  shader.uniforms.uSoft = { value: (this.userData.soft as number | undefined) ?? (this.userData.clean ? 0.5 : 0) }
  const cut = !this.userData.noCut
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
  if (this.userData.noCrease || this.userData.noInk) {
    shader.uniforms.uInkMask = this.userData.noInk ? INK_NONE : INK_MASK
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uInkMask;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tgl_FragColor.a = uInkMask;')
  }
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
    // (pass cel: noise "sapuan kuas" di warna dasar dihapus — permukaan cel anime rata & bersih)
    .replace(
      '#include <opaque_fragment>',
      `float dLum = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) + 1e-3;
	float oLum = dot( outgoingLight - totalEmissiveRadiance, vec3( 0.299, 0.587, 0.114 ) );
	float lit = clamp( oLum / dLum, 0.0, 2.0 );
	// batas terang/bayangan tegas (termasuk bayangan shadow map): sisi bayangan diberi warna
	// biru-ungu bersih, sisi terang sedikit hangat — bukan abu kotor
	float sw = max( fwidth( lit ) * 1.5, 0.02 );
	float sh = 1.0 - smoothstep( 0.8 - sw, 0.8 + sw, lit );
	outgoingLight *= mix( vec3( 1.03, 1.0, 0.95 ), mix( uShade, vec3( 1.26, 1.17, 1.16 ), uSoft ), sh );
	// bayangan awan bertepi tegas yang bergerak perlahan melintasi pulau
	if ( uCloud > 0.001 ) {
		vec2 cp = vWPos.xz * 0.03 + vec2( uWindT * 0.012, uWindT * 0.006 );
		float cn = pNoise( cp ) * 0.7 + pNoise( cp * 2.1 + 4.0 ) * 0.3;
		float cw = max( fwidth( cn ), 0.004 );
		outgoingLight *= mix( vec3( 1.0 ), uShade * 0.92, smoothstep( 0.62 - cw, 0.62 + cw, cn ) * 0.5 * uCloud );
	}
	// rim cel: garis cahaya tipis bertepi tegas di siluet sisi terang (bukan kilau plastik melebar).
	// Permukaan menghadap atas (tanah, lantai, meja) tidak diberi rim.
	float fres = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
	float up = dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
	float rim = smoothstep( 0.68, 0.74, fres ) * ( 1.0 - smoothstep( 0.35, 0.7, up ) );
	outgoingLight += rim * uRim * diffuseColor.rgb * 0.3 * ( 1.0 - sh );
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
  // (sejak pass cel, material "clean" & biasa memakai shader yang sama → satu program, bukan dua)
  return 'cel1' + (this.userData.noCut ? 'n' : '') + (this.userData.noCrease || this.userData.noInk ? 'c' : '') + (this.userData.wind ? 'w' + this.userData.wind : '')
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
    m.userData.soft = 0.8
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
// tokoh & kain: dua tingkat tegas (bayangan lebih terang dari dunia supaya wajah/gaun tetap bersih)
let rampClean: THREE.DataTexture | null = null
function gradientClean() {
  if (rampClean) return rampClean
  rampClean = celRamp([
    [0, 0.6],
    [0.5, 0.84],
    [0.58, 1],
  ])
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

// Permukaan rumput cel: hijau segar (warna diukur dari konsep #3: terang #9ec454–#abcc59, bayangan
// #51823d) dengan petak dua-nada bertepi halus + goresan helai pendek yang jarang & rapi.
export function grassCanvas() {
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#8fbf58'
  x.fillRect(0, 0, S, S)
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const wrap = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) draw(ox, oy)
  }
  // petak lebar terang/teduh (kontras kecil)
  for (let i = 0; i < 16; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(158,202,98,.5)' : 'rgba(120,174,80,.42)'
    const [px, py, rad, k] = [r() * S, r() * S, 34 + r() * 62, 0.5 + r() * 0.35]
    wrap((ox, oy) => {
      x.beginPath()
      x.ellipse(px + ox, py + oy, rad, rad * k, 0, 0, Math.PI * 2)
      x.fill()
    })
  }
  // goresan helai: V kecil
  x.lineCap = 'round'
  for (let i = 0; i < 90; i++) {
    x.strokeStyle = r() < 0.55 ? 'rgba(98,154,70,.6)' : 'rgba(186,220,124,.7)'
    x.lineWidth = 2
    const [px, py, h] = [r() * S, r() * S, 5 + r() * 6]
    wrap((ox, oy) => {
      x.beginPath()
      x.moveTo(px + ox - 3, py + oy - h)
      x.lineTo(px + ox, py + oy)
      x.lineTo(px + ox + 3.5, py + oy - h * 0.8)
      x.stroke()
    })
  }
  return c
}

// Jalan tanah cokelat muda (konsep: #ebbe8d terang, #d7aa7b tengah): bercak halus + bintik kecil.
// Batu aslinya geometri (Paths.tsx), jadi teksturnya sengaja tenang.
export function pathCanvas() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#d3a673'
  x.fillRect(0, 0, S, S)
  let s = 11
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const blob = (n: number, r0: number, r1: number, pick: () => string) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = pick()
      const [px, py, a, b, rot] = [r() * S, r() * S, r0 + r() * r1, 0.5 + r() * 0.4, r() * 3]
      for (const ox of [0, S, -S])
        for (const oy of [0, S, -S]) {
          x.beginPath()
          x.ellipse(px + ox, py + oy, a, a * b, rot, 0, Math.PI * 2)
          x.fill()
        }
    }
  }
  blob(12, 16, 30, () => (r() < 0.5 ? 'rgba(224,184,134,.5)' : 'rgba(194,146,98,.35)'))
  blob(34, 1.2, 2.4, () => (r() < 0.5 ? 'rgba(160,112,72,.6)' : 'rgba(240,212,170,.75)'))
  return c
}

// satu gambar jalan untuk semua pulau (tiap jalan hanya beda pengulangan)
let pathTex: THREE.Texture | null = null
export function pathTexture(rx: number, rz: number) {
  if (!pathTex) {
    pathTex = canvasTexture(pathCanvas())
    pathTex.wrapS = pathTex.wrapT = THREE.RepeatWrapping
  }
  const t = pathTex.clone()
  t.repeat.set(rx, rz)
  t.needsUpdate = true
  return t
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
