import { useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { HOOKS } from '../hooks'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { N8AOPass } from 'n8ao'
import { useSettings } from '../settings'
import { CelPipeline } from './CelPipeline'
import { fallbackToLite, LITE, TOUCH } from './quality'
import { PERF, perfFrame } from './perf'
import { Governor, tier, useTier } from './tier'
import { daytime } from './daytime'
import { PAINT, setInkMask } from './toon'
import { nav } from './nav'
import { useReady } from './ready'
import { useFinale } from '../theater'
import { useToko } from './tokoView'

// Sentuhan akhir gaya cel: garis tepi dari depth, cahaya terang sedikit berpendar (bloom), warna hangat &
// lembut (color grade). Shader & urutan pass ada di CelPipeline.ts; kualitas turun/naik otomatis di tier.ts.

// warna grade per suasana: [bayangan, highlight, kekuatan, vinyet]
// (pass cel: split-tone & vinyet jauh lebih tipis — gambar terang bersih, tidak keruh di tepi)
type Mood = readonly [string, string, number, number]
const MOOD = {
  day: ['#4a4f7a', '#fff6e6', 0.15, 0.06],
  dusk: ['#4a2f6a', '#ffcfa6', 0.55, 0.14],
  night: ['#1d2a66', '#cfd8ff', 0.6, 0.24],
  room: ['#4a3060', '#ffe2bd', 0.28, 0.14],
} as const satisfies Record<string, Mood>
// warna cahaya tepi (rim) karakter & benda per suasana
const RIM = { day: '#ffd9a8', dusk: '#ffa877', night: '#a9bcff', room: '#ffc98f' }
const ca = new THREE.Color()
const cb = new THREE.Color()

// kekuatan bloom (0.24 × bobot UnrealBloom lama yang dijumlahkan dari 5 tingkat, dibagi ke 3 tingkat)
const BLOOM = 0.24

// Hanya di mode dev: bot screenshot membaca jalur kualitas yang sedang aktif.
export const postState = { bloom: true, ao: false, level: 0, shadowHz: 30 }
if (HOOKS) Object.assign(window, { __post: postState })

export function Post() {
  if (LITE) return <LiteMonitor />
  return <FullPost />
}

// mode ringan: tanpa post-process, cukup turunkan resolusi kalau berat
function LiteMonitor() {
  const setDpr = useThree((s) => s.setDpr)
  useEffect(() => useReady.setState({ ready: true }), [])
  return <PerformanceMonitor onDecline={() => setDpr(1)} />
}

// pass akhir untuk jalur AO (desktop): warna dari n8ao, depth dari target adegan milik n8ao
class CelPass extends Pass {
  private cel: CelPipeline
  private camera: THREE.PerspectiveCamera
  private depth: () => THREE.Texture | null
  constructor(cel: CelPipeline, camera: THREE.PerspectiveCamera, depth: () => THREE.Texture | null) {
    super()
    this.cel = cel
    this.camera = camera
    this.depth = depth
  }
  render(gl: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.cel.compose(gl, readBuffer.texture, this.depth(), this.camera, this.renderToScreen ? null : writeBuffer)
  }
}

function FullPost() {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const get = useThree((s) => s.get)
  const state = useMemo(() => ({ broken: false, checked: false }), [])
  // pilihan grafis "otomatis" ↔ "penuh" mengubah jalur AO di HP: pipeline dibangun ulang saat itu
  // juga (tanpa muat ulang). "ringan" tetap memuat ulang halaman (lihat GameUi).
  const quality = useSettings((s) => s.quality)
  const pipe = useMemo(() => {
    // oklusi ambien (n8ao): bayangan kontak lembut di kaki rumah, bawah perabot, sela pohon.
    // Laptop/desktop: selama grafis bukan "ringan". HP & iPad: hanya kalau pemain memilih "penuh":
    // n8ao merender ulang adegan (+ depth/normal) dan mengganti MSAA dengan SMAA, terlalu mahal untuk "auto".
    const wantAO = quality !== 'ringan' && (!TOUCH || quality === 'penuh')
    // tidak semua GPU HP bisa menggambar ke tekstur half-float / multisample: cek dulu
    const ctx = gl.getContext()
    // kedua ekstensi diaktifkan (bukan `||` yang berhenti di yang pertama): target R32F milik n8ao
    // (depth setengah resolusi) hanya bisa dirender kalau EXT_color_buffer_float aktif
    const extHalf = !!ctx.getExtension('EXT_color_buffer_half_float')
    const extFloat = !!ctx.getExtension('EXT_color_buffer_float')
    const type = extHalf || extFloat ? THREE.HalfFloatType : THREE.UnsignedByteType
    const cel = new CelPipeline(type)
    const cam = camera as THREE.PerspectiveCamera
    // satu-satunya target ukuran penuh: warna + depth, MSAA. Di jalur AO baru dibuat kalau AO dimatikan.
    const main = new THREE.WebGLRenderTarget(1, 1, { type, samples: Math.min(TOUCH || wantAO ? 2 : 4, gl.capabilities.maxSamples) })
    main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    const buf = gl.getDrawingBufferSize(new THREE.Vector2())
    let ao: { composer: EffectComposer; drop: () => void } | null = null
    if (wantAO) {
      const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }))
      // ukuran asli dipasang SEBELUM pass ditambahkan: addPass() langsung memberi ukuran composer ke
      // tiap pass. Kalau masih 1×1, target setengah resolusi n8ao jadi 0.5 px → framebuffer tidak
      // lengkap (GL 1286) di frame pertama → dikira GPU gagal → pindah ke mode ringan.
      composer.setPixelRatio(1)
      composer.setSize(buf.x, buf.y)
      const n8 = new N8AOPass(scene, camera, 512, 512)
      n8.autosetGamma = false
      // cel: kontak tetap ada, tapi tipis & berwarna (bukan kotoran gelap)
      Object.assign(n8.configuration, { aoRadius: 1.2, distanceFalloff: 0.5, intensity: 2.0, halfRes: true, gammaCorrection: false, color: new THREE.Color('#3b3270') })
      n8.setQualityMode(TOUCH ? 'Performance' : 'Low')
      composer.addPass(n8)
      composer.addPass(new CelPass(cel, cam, () => (n8 as unknown as { beautyRenderTarget: THREE.WebGLRenderTarget }).beautyRenderTarget.depthTexture))
      // tanpa MSAA (n8ao merender sendiri): haluskan tepi dengan SMAA
      composer.addPass(new SMAAPass(buf.x, buf.y))
      ao = {
        composer,
        drop: () => {
          for (const p of composer.passes) (p as { dispose?: () => void }).dispose?.()
          composer.dispose()
        },
      }
    }
    postState.ao = !!ao
    state.checked = false // render target baru: cek ulang di frame pertama
    const resize = () => {
      const s = get()
      gl.getDrawingBufferSize(buf)
      if (ao) ao.composer.setSize(buf.x, buf.y)
      else main.setSize(buf.x, buf.y)
      cel.setSize(buf.x, buf.y, s.viewport.dpr)
    }
    resize()
    return {
      cel,
      main,
      resize,
      render() {
        if (ao) return ao.composer.render()
        gl.setRenderTarget(main)
        gl.render(scene, cam)
        cel.compose(gl, main.texture, main.depthTexture, cam, null)
      },
      /** fps turun di desktop: AO + SMAA dilepas lebih dulu, tepi tetap halus lewat MSAA 2x */
      shedAO() {
        if (!ao) return false
        ao.drop()
        ao = null
        postState.ao = false
        resize()
        return true
      },
      dispose() {
        ao?.drop()
        main.depthTexture?.dispose()
        main.dispose()
        cel.dispose()
      },
    }
  }, [gl, scene, camera, quality, state, get])
  const governor = useMemo(() => new Governor(() => pipe.shedAO()), [pipe])
  useEffect(() => pipe.resize(), [pipe, dpr, size])
  useEffect(() => () => pipe.dispose(), [pipe])

  // Pemanasan shader (B9): semua program adegan dikompilasi di belakang layar muat / tirai putih, jadi
  // frame pertama dan benda yang baru muncul kemudian (malam, marker, amplop) tidak menyentak.
  useLayoutEffect(() => {
    useReady.setState({ ready: false })
    let live = true
    const done = () => {
      if (!live) return
      live = false
      governor.reset()
      useReady.setState({ ready: true })
    }
    const back = gl.getRenderTarget()
    gl.setRenderTarget(pipe.main) // program dikompilasi untuk keluaran linear tanpa tone mapping, sama dengan saat digambar
    // tanpa ekstensi ini compileAsync hanya mencatat peringatan lalu tetap menunggu seluruh kompilasi
    if (gl.extensions.has('KHR_parallel_shader_compile')) gl.compileAsync(scene, camera).then(done, done)
    else {
      gl.compile(scene, camera)
      done()
    }
    gl.setRenderTarget(back)
    const late = setTimeout(done, 6000)
    return () => {
      live = false
      clearTimeout(late)
    }
    // hanya sekali per adegan (World dipasang ulang tiap pindah adegan)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const last = useMemo(() => ({ t: 0 }), [])
  useFrame(() => {
    if (!useReady.getState().ready) return
    const now = performance.now()
    if (last.t) governor.tick((now - last.t) / 1000)
    last.t = now
    const { cel } = pipe
    cel.bloom = tier.bloom ? BLOOM : 0
    postState.bloom = tier.bloom
    postState.level = useTier.getState().level
    postState.shadowHz = tier.shadowHz
    // suasana warna mengikuti waktu hari (desa) atau lampu hangat (ruang nonton)
    const u = cel.uniforms
    // Toko Bunga (Fase 3) memakai suasana hangat ruang dalam, sama dengan ruang nonton (hanya nilai uniform)
    const room = nav.scene === 'room' || useToko.getState().on
    const v = Math.max(0, daytime.v)
    let A: Mood = MOOD.day
    let B: Mood = MOOD.dusk
    let k = v
    if (room) {
      A = B = useFinale.getState().step !== 'off' ? MOOD.night : MOOD.room
      k = 0
    } else if (v > 1) {
      A = MOOD.dusk
      B = MOOD.night
      k = v - 1
    }
    u.uShadow.value.lerp(ca.set(A[0]).lerp(cb.set(B[0]), k), 0.05)
    u.uHigh.value.lerp(ca.set(A[1]).lerp(cb.set(B[1]), k), 0.05)
    u.uTint.value += (A[2] + (B[2] - A[2]) * k - u.uTint.value) * 0.05
    u.uVig.value += (A[3] + (B[3] - A[3]) * k - u.uVig.value) * 0.05
    u.uCozy.value = room ? 1 : 0
    const rimA = room ? RIM.room : v > 1 ? RIM.dusk : RIM.day
    const rimB = room ? RIM.room : v > 1 ? RIM.night : RIM.dusk
    PAINT.uRim.value.lerp(ca.set(rimA).lerp(cb.set(rimB), k), 0.05)
    setInkMask(!state.broken)
    if (state.broken) {
      gl.setRenderTarget(null)
      gl.render(scene, camera)
      return
    }
    try {
      pipe.render()
      if (PERF) perfFrame(gl, now)
      // frame pertama: pastikan render target benar-benar bisa dipakai
      if (!state.checked) {
        state.checked = true
        const c = gl.getContext()
        const err = c.getError()
        if (err !== c.NO_ERROR) throw new Error('gl error ' + err)
      }
    } catch (e) {
      state.broken = true
      fallbackToLite(String(e))
    }
  }, 1)
  return null
}
