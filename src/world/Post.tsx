import { useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { N8AOPass } from 'n8ao'
import { useSettings } from '../settings'
import { grassQuality } from './Grass'
import { fallbackToLite, LITE, TOUCH } from './quality'
import { daytime } from './daytime'
import { PAINT, setInkMask } from './toon'
import { nav } from './nav'
import { useFinale } from '../theater'

// Sentuhan akhir bergaya lukisan: cahaya terang sedikit berpendar (bloom), warna hangat
// & lembut (color grade), dan butir kertas yang sangat tipis. Kualitas turun otomatis di HP berat.

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uWarm: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uShadow: { value: new THREE.Color('#2b1d3a') }, // warna bayangan terangkat
    uHigh: { value: new THREE.Color('#fff2dc') }, // warna highlight
    uTint: { value: 0.0 }, // kekuatan split-tone
    uVig: { value: 0.22 },
    uCozy: { value: 0.0 }, // ruang nonton: hitam lebih dalam & warna lebih pekat (lampu hangat di malam hari)
    uTilt: { value: 0.0 }, // blur miniatur atas/bawah (0 = mati)
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uWarm;
uniform vec2 uRes;
uniform vec3 uShadow;
uniform vec3 uHigh;
uniform float uTint;
uniform float uVig;
uniform float uTilt;
uniform float uCozy;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // tilt-shift: pita tengah tajam, atas & bawah sedikit kabur (desa terasa seperti miniatur)
  // (lebih tipis dari dulu: hanya tepi paling atas/bawah, supaya karakter & latar tengah tetap tajam)
  if (uTilt > 0.001) {
    float band = smoothstep(0.3, 0.56, abs(vUv.y - 0.5)) * uTilt;
    if (band > 0.01) {
      vec2 px = band * 1.6 / uRes;
      vec3 acc = c * 0.2;
      acc += texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv + vec2(2.0 * px.x, 0.0)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv - vec2(2.0 * px.x, 0.0)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv + vec2(0.0, 2.0 * px.y)).rgb * 0.1;
      acc += texture2D(tDiffuse, vUv - vec2(0.0, 2.0 * px.y)).rgb * 0.1;
      c = acc;
    }
  }
  // (input sudah di-tone-map Neutral oleh OutputPass — warna jenuh tidak bergeser seperti ACES)
  // cel anime bersih: kontras kecil, hitam TIDAK diangkat (tanpa kabut ungu), saturasi sedang
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.06);
  c = mix(c, max(c - 0.055, 0.0) * 1.06, uCozy);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.02 + 0.2 * uCozy + 0.04 * (1.0 - abs(l * 2.0 - 1.0)));
  // highlight sedikit hangat, bayangan sedikit dingin (tipis — warna asli tetap bersih)
  c *= mix(vec3(1.0), vec3(1.025, 1.0, 0.96), uWarm * smoothstep(0.45, 1.0, l));
  c *= mix(vec3(0.97, 0.98, 1.04), vec3(1.0), smoothstep(0.05, 0.35, l));
  c = clamp(c, 0.0, 1.0);
  // split-tone waktu hari: bayangan & highlight diwarnai
  c = mix(c, c * (uShadow * 2.0) , uTint * (1.0 - smoothstep(0.0, 0.55, l)) * 0.5);
  c = mix(c, c * (uHigh * 1.08), uTint * smoothstep(0.45, 1.0, l) * 0.6);
  // vinyet lembut
  vec2 q = vUv - 0.5;
  float v = smoothstep(0.85, 0.25, length(q * vec2(1.0, 1.25)));
  c *= mix(1.0 - uVig, 1.0, v);
  // (butir kertas dihapus untuk gaya cel bersih) — hanya dither ±0.5/255 statis anti-banding
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`,
}

// Garis tepi cel (pass 2): deteksi tepi dari depth buffer di layar — SATU pass layar penuh untuk
// seluruh dunia (0 draw call tambahan, beda dengan inverted hull per mesh). Laplacian dari 1/z:
// bidang datar (tanah, lantai) linear di 1/z → nol, jadi tanah miring tidak bergaris; garis hanya
// di siluet & lipatan tajam, digambar di sisi benda yang lebih dekat. Warna garis = warna benda
// digelapkan ke cokelat-ungu (garis berwarna ala anime, bukan hitam pekat).
// Iter3: garis kedua untuk LIPATAN cembung (sudut kotak, papan, tiang, batu). Laplacian 1/z dibagi
// sudut per piksel = selisih tangen kemiringan dua bidang, jadi ambangnya sama di semua jarak & resolusi.
// Dedaunan menulis alpha 0.8 (INK_MASK) → hanya siluet; rumput 0 (INK_NONE) → tanpa garis. Jumlah baca tekstur tidak bertambah berarti.
const INK = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 170 },
    uStrength: { value: 0.92 },
    uPx: { value: 0.001 }, // sudut (tangen) per langkah sampel
    uInk: { value: new THREE.Color('#3a2630') },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uStrength;
uniform float uPx;
uniform vec3 uInk;
varying vec2 vUv;
float W(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  return 1.0 / max(-perspectiveDepthToViewZ(d, uNear, uFar), 1e-3);
}
void main() {
  vec4 col = texture2D(tDiffuse, vUv);
  float w = W(vUv);
  vec2 dx = vec2(uTexel.x, 0.0);
  vec2 dy = vec2(0.0, uTexel.y);
  float l = W(vUv - dx), r = W(vUv + dx), u = W(vUv + dy), d = W(vUv - dy);
  // positif bila piksel ini lebih dekat dari rata-rata tetangganya (sisi dalam siluet)
  float e = max(w - 0.5 * (l + r), w - 0.5 * (u + d));
  float rel = e / w;
  float solid = step(0.9, col.a); // 0 = dedaunan
  float edge = smoothstep(mix(0.07, 0.03, solid), mix(0.17, 0.085, solid), rel);
  // garis memudar di kejauhan (latar & rumpun jauh tidak jadi coretan/bintik)
  float z = 1.0 / w;
  edge *= 1.0 - smoothstep(10.0, 50.0, z);
  float crease = smoothstep(0.6, 1.15, rel / uPx) * solid * (1.0 - smoothstep(7.0, 24.0, z));
  edge = max(edge, crease * 0.62) * smoothstep(0.7, 0.78, col.a); // piksel campuran MSAA di tepi helai rumput ikut dilewati
  // langit (depth = 1) tidak pernah diberi garis
  if (texture2D(tDepth, vUv).r > 0.99999) edge = 0.0;
  col.rgb = mix(col.rgb, col.rgb * uInk * 2.2, edge * uStrength);
  gl_FragColor = vec4(col.rgb, 1.0);
}`,
}

// warna grade per suasana: [bayangan, highlight, kekuatan, vinyet]
// (pass cel: split-tone & vinyet jauh lebih tipis — gambar terang bersih, tidak keruh di tepi)
const MOOD = {
  day: ['#4a4f7a', '#fff6e6', 0.15, 0.06],
  dusk: ['#4a2f6a', '#ffcfa6', 0.55, 0.14],
  night: ['#1d2a66', '#cfd8ff', 0.6, 0.24],
  room: ['#4a3060', '#ffe2bd', 0.28, 0.14],
} as const
// warna cahaya tepi (rim) karakter & benda per suasana
const RIM = { day: '#ffd9a8', dusk: '#ffa877', night: '#a9bcff', room: '#ffc98f' }
const ca = new THREE.Color()
const cb = new THREE.Color()

// tilt-shift (blur miniatur) dimatikan di gaya cel: tepi atas/bawah harus tajam & bersih
export const postState = { bloom: true, tilt: false, ao: false }
// Hanya di mode dev: bot screenshot membaca jalur kualitas yang sedang aktif.
if (import.meta.env.DEV) Object.assign(window, { __post: postState })

export function Post() {
  if (LITE) return <LiteMonitor />
  return <FullPost />
}

// mode ringan: tanpa post-process, cukup turunkan resolusi kalau berat
function LiteMonitor() {
  const setDpr = useThree((s) => s.setDpr)
  return <PerformanceMonitor onDecline={() => setDpr(1)} />
}

function FullPost() {
  const { gl, scene, camera, size } = useThree()
  const setDpr = useThree((s) => s.setDpr)
  const dpr = useThree((s) => s.viewport.dpr)
  const broken = useMemo(() => ({ v: false }), [])
  const checked = useMemo(() => ({ v: false }), [])
  const get = useThree((s) => s.get)
  // pilihan grafis "otomatis" ↔ "penuh" mengubah jalur AO di HP: composer dibangun ulang saat itu
  // juga (tanpa muat ulang). "ringan" tetap memuat ulang halaman (lihat GameUi).
  const quality = useSettings((s) => s.quality)
  const { composer, bloom, grade, ao, plain, smaa, ink } = useMemo(() => {
    const q = quality
    const wantAO = q !== 'ringan' && (!TOUCH || q === 'penuh')
    // tidak semua GPU HP bisa menggambar ke tekstur half-float / multisample: cek dulu
    const ctx = gl.getContext()
    // kedua ekstensi diaktifkan (bukan `||` yang berhenti di yang pertama): target R32F milik n8ao
    // (depth setengah resolusi) hanya bisa dirender kalau EXT_color_buffer_float aktif
    const extHalf = !!ctx.getExtension('EXT_color_buffer_half_float')
    const extFloat = !!ctx.getExtension('EXT_color_buffer_float')
    const half = gl.capabilities.isWebGL2 && (extHalf || extFloat)
    // Antialias: satu jalur saja. Dengan AO, n8ao merender adegan sendiri dan tepi dihaluskan SMAA,
    // jadi render target composer tanpa MSAA (samples=0) — MSAA di sini hanya biaya resolve sia-sia.
    // Tanpa AO: RenderPass biasa + MSAA.
    const samples = !wantAO && gl.capabilities.isWebGL2 ? Math.min(TOUCH ? 2 : 4, gl.capabilities.maxSamples) : 0
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, samples })
    // depth adegan dipakai pass garis tepi (jalur tanpa AO; jalur AO memakai depth milik n8ao)
    rt.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    const composer = new EffectComposer(gl, rt)
    // ukuran asli dipasang SEBELUM pass ditambahkan: addPass() langsung memberi ukuran composer ke
    // tiap pass. Kalau masih 1×1, target setengah resolusi n8ao jadi 0.5 px → framebuffer tidak
    // lengkap (GL 1286) di frame pertama → dikira GPU gagal → pindah ke mode ringan.
    {
      const st = get()
      composer.setPixelRatio(st.viewport.dpr)
      composer.setSize(st.size.width, st.size.height)
    }
    // oklusi ambien (n8ao): bayangan kontak lembut di kaki rumah, bawah perabot, sela pohon.
    // Laptop/desktop: selama grafis bukan "ringan". HP: hanya kalau pemain memilih "penuh" —
    // n8ao merender ulang adegan (+ depth/normal) dan mengganti MSAA dengan SMAA, terlalu mahal
    // untuk HP kelas bawah. Mode "auto" di HP memakai kontak murah: bayangan blob yang lebih pekat
    // + perabot ikut membuat bayangan + kotak bayangan matahari yang lebih rapat.
    // Jalur turun otomatis tetap: PerformanceMonitor mematikan AO paling dulu kalau fps turun.
    let ao: InstanceType<typeof N8AOPass> | null = null
    const plain = new RenderPass(scene, camera)
    composer.addPass(plain)
    if (wantAO) {
      plain.enabled = false
      ao = new N8AOPass(scene, camera, 512, 512)
      ao.autosetGamma = false
      Object.assign(ao.configuration, { aoRadius: 1.2, distanceFalloff: 0.5, intensity: 2.0, halfRes: true, gammaCorrection: false, color: new THREE.Color('#3b3270') }) // cel: kontak tetap ada, tapi tipis & berwarna (bukan kotoran gelap)
      ao.setQualityMode(TOUCH ? 'Performance' : 'Low')
      composer.addPass(ao)
    }
    postState.ao = !!ao
    // garis tepi cel: dipasang sebelum bloom; depth diambil dari target yang baru saja dirender
    const ink = new ShaderPass(INK)
    const inkRender = ink.render.bind(ink)
    ink.render = (r, wb, rb, dt, mask) => {
      const aoOn = ao && ao.enabled
      const dtex = aoOn ? (ao as unknown as { beautyRenderTarget: THREE.WebGLRenderTarget }).beautyRenderTarget.depthTexture : rb.depthTexture
      ink.uniforms.tDepth.value = dtex
      const cam = camera as THREE.PerspectiveCamera
      ink.uniforms.uNear.value = cam.near
      ink.uniforms.uFar.value = cam.far
      ink.uniforms.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * ink.uniforms.uTexel.value.y
      if (!dtex) return void (ink.needsSwap = false)
      ink.needsSwap = true
      inkRender(r, wb, rb, dt, mask)
    }
    composer.addPass(ink)
    // bloom hanya untuk yang benar-benar terang (lampu, lilin, emisif), tidak mencuci dinding putih
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.24, 0.5, 0.95)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
    // tanpa MSAA (n8ao merender sendiri): haluskan tepi dengan SMAA
    const smaa = wantAO ? new SMAAPass(512, 512) : null
    if (smaa) composer.addPass(smaa)
    const grade = new ShaderPass(GRADE)
    composer.addPass(grade)
    checked.v = false // render target baru: cek ulang di frame pertama
    return { composer, bloom, grade, ao, plain, smaa, ink }
  }, [gl, scene, camera, quality, checked, get])
  useEffect(() => {
    composer.setPixelRatio(dpr)
    composer.setSize(size.width, size.height)
    grade.uniforms.uRes.value.set(size.width * dpr, size.height * dpr)
    // tebal garis ±1 px CSS (di layar dpr tinggi tetap terlihat, bukan rambut tipis)
    const k = Math.max(1, dpr * 0.9)
    ink.uniforms.uTexel.value.set(k / (size.width * dpr), k / (size.height * dpr))
    // bloom di resolusi rendah: murah & tetap lembut
    bloom.resolution.set(size.width / 2, size.height / 2)
  }, [composer, bloom, grade, ink, dpr, size])
  useEffect(
    () => () => {
      // composer lama dibuang utuh (render target + pass n8ao/SMAA/bloom) saat dibangun ulang
      for (const p of composer.passes) (p as { dispose?: () => void }).dispose?.()
      composer.dispose()
    },
    [composer],
  )
  useFrame(({ clock }) => {
    bloom.enabled = postState.bloom
    grade.uniforms.uTime.value = clock.elapsedTime % 10
    // suasana warna mengikuti waktu hari (desa) atau lampu hangat (ruang nonton)
    const u = grade.uniforms
    const room = nav.scene === 'room'
    const v = Math.max(0, daytime.v)
    const pick = (k: 0 | 1, m: readonly (string | number)[]) => m[k] as string
    let A: readonly (string | number)[] = MOOD.day
    let B: readonly (string | number)[] = MOOD.dusk
    let k = v
    if (room) {
      A = B = useFinale.getState().step !== 'off' ? MOOD.night : MOOD.room
      k = 0
    } else if (v > 1) {
      A = MOOD.dusk
      B = MOOD.night
      k = v - 1
    }
    ca.set(pick(0, A)).lerp(cb.set(pick(0, B)), k)
    u.uShadow.value.lerp(ca, 0.05)
    ca.set(pick(1, A)).lerp(cb.set(pick(1, B)), k)
    u.uHigh.value.lerp(ca, 0.05)
    u.uTint.value += ((A[2] as number) + ((B[2] as number) - (A[2] as number)) * k - u.uTint.value) * 0.05
    u.uVig.value += ((A[3] as number) + ((B[3] as number) - (A[3] as number)) * k - u.uVig.value) * 0.05
    u.uCozy.value = room ? 1 : 0
    u.uTilt.value = postState.tilt && !room ? 1 : 0
    const rimA = room ? RIM.room : v > 1 ? RIM.dusk : RIM.day
    const rimB = room ? RIM.room : v > 1 ? RIM.night : RIM.dusk
    ca.set(rimA).lerp(cb.set(rimB), k)
    PAINT.uRim.value.lerp(ca, 0.05)
    setInkMask(!broken.v)
    if (broken.v) {
      gl.render(scene, camera)
      return
    }
    try {
      composer.render()
      // frame pertama: pastikan render target benar-benar bisa dipakai
      if (!checked.v) {
        checked.v = true
        const c = gl.getContext()
        const err = c.getError()
        if (err !== c.NO_ERROR) throw new Error('gl error ' + err)
      }
    } catch (e) {
      broken.v = true
      fallbackToLite(String(e))
    }
  }, 1)
  return (
    <PerformanceMonitor
      onDecline={() => {
        // HP berat: matikan bloom dulu, lalu turunkan resolusi, lalu persingkat jarak rumput
        if (ao && ao.enabled) {
          // AO dan SMAA satu paket: SMAA hanya ada untuk menggantikan MSAA di jalur AO
          ao.enabled = false
          if (smaa) smaa.enabled = false
          // tepi tetap halus: render target composer pindah ke MSAA ringan (2x). dispose() memaksa
          // three membuat ulang buffernya dengan jumlah sampel baru pada frame berikutnya.
          const ms = gl.capabilities.isWebGL2 ? Math.min(2, gl.capabilities.maxSamples) : 0
          for (const t of [composer.renderTarget1, composer.renderTarget2]) {
            t.samples = ms
            t.dispose()
          }
          plain.enabled = true
          postState.ao = false
        }
        else if (postState.tilt) postState.tilt = false
        else if (postState.bloom) postState.bloom = false
        else if (gl.getPixelRatio() > 1.05) setDpr(1)
        else grassQuality.far = Math.max(18, grassQuality.far - 8)
      }}
    />
  )
}
