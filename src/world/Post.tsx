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
import { PAINT } from './toon'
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
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // tilt-shift: pita tengah tajam, atas & bawah sedikit kabur (desa terasa seperti miniatur)
  if (uTilt > 0.001) {
    float band = smoothstep(0.18, 0.5, abs(vUv.y - 0.52)) * uTilt;
    if (band > 0.01) {
      vec2 px = band * 2.6 / uRes;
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
  // kontras lembut (kurva S kecil) + bayangan sedikit terangkat ke ungu hangat
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  c = c * 0.94 + vec3(0.045, 0.035, 0.06);
  // saturasi naik sedikit, highlight sedikit keemasan
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.1);
  c *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), uWarm * smoothstep(0.35, 1.0, l));
  // split-tone waktu hari: bayangan & highlight diwarnai
  c = mix(c, c * (uShadow * 2.0) , uTint * (1.0 - smoothstep(0.0, 0.55, l)) * 0.5);
  c = mix(c, c * (uHigh * 1.08), uTint * smoothstep(0.45, 1.0, l) * 0.6);
  // vinyet lembut
  vec2 q = vUv - 0.5;
  float v = smoothstep(0.85, 0.25, length(q * vec2(1.0, 1.25)));
  c *= mix(1.0 - uVig, 1.0, v);
  // butir kertas
  float n = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) * 0.022;
  gl_FragColor = vec4(c, 1.0);
}`,
}

// warna grade per suasana: [bayangan, highlight, kekuatan, vinyet]
const MOOD = {
  day: ['#3a2a40', '#fff3dc', 0.25, 0.18],
  dusk: ['#3b1f4a', '#ffc79a', 0.75, 0.26],
  night: ['#1d2550', '#cfd8ff', 0.7, 0.32],
  room: ['#3a1f2a', '#ffe0b8', 0.55, 0.3],
} as const
// warna cahaya tepi (rim) karakter & benda per suasana
const RIM = { day: '#ffd9a8', dusk: '#ffa877', night: '#a9bcff', room: '#ffc98f' }
const ca = new THREE.Color()
const cb = new THREE.Color()

export const postState = { bloom: true, tilt: !TOUCH }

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
  const { composer, bloom, grade, ao, plain } = useMemo(() => {
    // tidak semua GPU HP bisa menggambar ke tekstur half-float / multisample: cek dulu
    const ctx = gl.getContext()
    const half = gl.capabilities.isWebGL2 && (!!ctx.getExtension('EXT_color_buffer_half_float') || !!ctx.getExtension('EXT_color_buffer_float'))
    const samples = gl.capabilities.isWebGL2 ? Math.min(TOUCH ? 2 : 4, gl.capabilities.maxSamples) : 0
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, samples })
    const composer = new EffectComposer(gl, rt)
    // oklusi ambien (n8ao): bayangan kontak lembut di kaki rumah, bawah perabot, sela pohon.
    // Hanya di laptop/desktop dengan grafis bukan "ringan"; HP memakai RenderPass biasa + MSAA.
    const wantAO = !TOUCH && useSettings.getState().quality !== 'ringan'
    let ao: InstanceType<typeof N8AOPass> | null = null
    const plain = new RenderPass(scene, camera)
    composer.addPass(plain)
    if (wantAO) {
      plain.enabled = false
      ao = new N8AOPass(scene, camera, 512, 512)
      ao.autosetGamma = false
      Object.assign(ao.configuration, { aoRadius: 1.4, distanceFalloff: 0.55, intensity: 2.4, halfRes: true, gammaCorrection: false, color: new THREE.Color('#2a1c38') })
      ao.setQualityMode('Performance')
      composer.addPass(ao)
    }
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.86)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
    // tanpa MSAA (n8ao merender sendiri): haluskan tepi dengan SMAA
    const smaa = wantAO ? new SMAAPass(512, 512) : null
    if (smaa) composer.addPass(smaa)
    const grade = new ShaderPass(GRADE)
    composer.addPass(grade)
    return { composer, bloom, grade, ao, plain }
  }, [gl, scene, camera])
  useEffect(() => {
    composer.setPixelRatio(dpr)
    composer.setSize(size.width, size.height)
    grade.uniforms.uRes.value.set(size.width * dpr, size.height * dpr)
    // bloom di resolusi rendah: murah & tetap lembut
    bloom.resolution.set(size.width / 2, size.height / 2)
  }, [composer, bloom, grade, dpr, size])
  useEffect(() => () => composer.dispose(), [composer])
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
    u.uTilt.value = postState.tilt && !room ? 1 : 0
    const rimA = room ? RIM.room : v > 1 ? RIM.dusk : RIM.day
    const rimB = room ? RIM.room : v > 1 ? RIM.night : RIM.dusk
    ca.set(rimA).lerp(cb.set(rimB), k)
    PAINT.uRim.value.lerp(ca, 0.05)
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
          ao.enabled = false
          plain.enabled = true
        }
        else if (postState.tilt) postState.tilt = false
        else if (postState.bloom) postState.bloom = false
        else if (gl.getPixelRatio() > 1.05) setDpr(1)
        else grassQuality.far = Math.max(18, grassQuality.far - 8)
      }}
    />
  )
}
